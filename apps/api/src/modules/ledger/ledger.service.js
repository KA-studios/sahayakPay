import crypto from 'node:crypto';
import { parsePaise } from './money.js';
import { claimIdempotencyKey, hashCanonicalRequest, saveIdempotencyResponse } from './idempotency.js';

function makeError(statusCode, code, message) {
  const err = new Error(message);
  err.statusCode = statusCode;
  err.code = code;
  return err;
}

/**
 * Verify double-entry invariant: >= 2 lines, each line has debit XOR credit > 0,
 * and SUM(debit_paise) == SUM(credit_paise).
 */
export function assertBalancedLines(lines) {
  if (!Array.isArray(lines) || lines.length < 2) {
    throw makeError(422, 'UNBALANCED_JOURNAL_ENTRY', 'Journal entry requires at least 2 lines');
  }

  let totalDebit = 0n;
  let totalCredit = 0n;

  for (const line of lines) {
    const debit = parsePaise(line.debitPaise ?? '0');
    const credit = parsePaise(line.creditPaise ?? '0');
    if ((debit > 0n && credit > 0n) || (debit === 0n && credit === 0n)) {
      throw makeError(422, 'INVALID_JOURNAL_LINE', 'Each journal line must have either debit or credit > 0');
    }
    totalDebit += debit;
    totalCredit += credit;
  }

  if (totalDebit !== totalCredit || totalDebit === 0n) {
    throw makeError(422, 'UNBALANCED_JOURNAL_ENTRY', 'Journal entry debits must equal credits');
  }
}

async function postJournalEntry({ sequelize, transaction, userId, transactionId, postingKey, description, reversalOf = null, lines }) {
  assertBalancedLines(lines);

  const [[entry]] = await sequelize.query(
    `INSERT INTO journal_entries (user_id, transaction_id, posting_key, status, description, reversal_of)
     VALUES (:userId, :transactionId, :postingKey, 'POSTED', :description, :reversalOf)
     RETURNING id, posting_key, posted_at`,
    {
      replacements: { userId, transactionId, postingKey, description, reversalOf },
      transaction,
    }
  );

  for (const line of lines) {
    const debit = parsePaise(line.debitPaise ?? '0');
    const credit = parsePaise(line.creditPaise ?? '0');

    await sequelize.query(
      `INSERT INTO journal_lines (journal_entry_id, ledger_account_id, debit_paise, credit_paise)
       VALUES (:entryId, :ledgerAccountId, :debit, :credit)`,
      {
        replacements: {
          entryId: entry.id,
          ledgerAccountId: line.ledgerAccountId,
          debit: debit.toString(),
          credit: credit.toString(),
        },
        transaction,
      }
    );

    // Update projection balance respecting account normal balance
    const [[acct]] = await sequelize.query(
      `SELECT normal_balance FROM ledger_accounts WHERE id = :ledgerAccountId`,
      { replacements: { ledgerAccountId: line.ledgerAccountId }, transaction }
    );
    const delta = acct.normal_balance === 'DEBIT' ? debit - credit : credit - debit;

    await sequelize.query(
      `UPDATE account_balances
       SET balance_paise = balance_paise + :delta, version = version + 1, updated_at = NOW()
       WHERE ledger_account_id = :ledgerAccountId`,
      {
        replacements: {
          ledgerAccountId: line.ledgerAccountId,
          delta: delta.toString(),
        },
        transaction,
      }
    );
  }

  return entry;
}

export async function createLedgerTransaction({ sequelize, userId, idempotencyKey, payload }) {
  if (!idempotencyKey) {
    throw makeError(400, 'IDEMPOTENCY_KEY_REQUIRED', 'Idempotency-Key header is required');
  }

  const amount = parsePaise(payload.amountPaise);
  if (amount <= 0n) {
    throw makeError(422, 'INVALID_AMOUNT', 'Transaction amount must be greater than 0 paise');
  }

  const requestHash = hashCanonicalRequest(payload);

  return sequelize.transaction(async (transaction) => {
    const claim = await claimIdempotencyKey({
      sequelize,
      transaction,
      userId,
      operation: 'CREATE_TRANSACTION',
      idempotencyKey,
      requestHash,
    });

    if (claim.status === 'REPLAY') {
      return { statusCode: claim.responseStatus || 201, body: claim.responseBody, replayed: true };
    }

    const [ledgerRows] = await sequelize.query(
      `SELECT id, code FROM ledger_accounts WHERE user_id = :userId`,
      { replacements: { userId }, transaction }
    );
    const byCode = Object.fromEntries(ledgerRows.map((r) => [r.code, r.id]));

    if (!byCode.CASH_ASSET || !byCode.INCOME_GENERAL || !byCode.EXPENSE_GENERAL) {
      throw makeError(500, 'LEDGER_NOT_INITIALIZED', 'User ledger accounts are missing');
    }

    // Enforce available balance check for EXPENSE
    if (payload.type === 'EXPENSE') {
      const [[cashBal]] = await sequelize.query(
        `SELECT balance_paise FROM account_balances WHERE ledger_account_id = :id FOR UPDATE`,
        { replacements: { id: byCode.CASH_ASSET }, transaction }
      );
      if (BigInt(cashBal.balance_paise) < amount) {
        throw makeError(409, 'INSUFFICIENT_AVAILABLE_FUNDS', 'Insufficient available balance for expense');
      }
    }

    const [[txRow]] = await sequelize.query(
      `INSERT INTO transactions (
         user_id, type, status, source, amount_paise, currency,
         source_account_id, destination_account_id, category_id,
         merchant_name, note, confirmed_at
       ) VALUES (
         :userId, :type, 'POSTED', 'MANUAL', :amountPaise, :currency,
         :sourceAccountId, :destinationAccountId, :categoryId,
         :merchantName, :note, NOW()
       )
       RETURNING id, type, status, amount_paise, currency, merchant_name, note, version, created_at`,
      {
        replacements: {
          userId,
          type: payload.type,
          amountPaise: amount.toString(),
          currency: payload.currency || 'INR',
          sourceAccountId: payload.sourceAccountId || null,
          destinationAccountId: payload.destinationAccountId || null,
          categoryId: payload.categoryId || null,
          merchantName: payload.merchantName || null,
          note: payload.note || null,
        },
        transaction,
      }
    );

    const lines =
      payload.type === 'INCOME' || payload.type === 'REFUND'
        ? [
            { ledgerAccountId: byCode.CASH_ASSET, debitPaise: amount.toString(), creditPaise: '0' },
            { ledgerAccountId: byCode.INCOME_GENERAL, debitPaise: '0', creditPaise: amount.toString() },
          ]
        : [
            { ledgerAccountId: byCode.EXPENSE_GENERAL, debitPaise: amount.toString(), creditPaise: '0' },
            { ledgerAccountId: byCode.CASH_ASSET, debitPaise: '0', creditPaise: amount.toString() },
          ];

    const journalEntry = await postJournalEntry({
      sequelize,
      transaction,
      userId,
      transactionId: txRow.id,
      postingKey: `tx:${txRow.id}`,
      description: `${payload.type} ${payload.merchantName || ''}`.trim(),
      lines,
    });

    await sequelize.query(
      `INSERT INTO outbox_events (aggregate_type, aggregate_id, event_type, payload)
       VALUES ('TRANSACTION', :aggregateId, 'TRANSACTION_POSTED', :payload::jsonb)`,
      {
        replacements: {
          aggregateId: txRow.id,
          payload: JSON.stringify({
            transactionId: txRow.id,
            journalEntryId: journalEntry.id,
            userId,
            type: txRow.type,
            amountPaise: String(txRow.amount_paise),
          }),
        },
        transaction,
      }
    );

    const responseBody = {
      id: txRow.id,
      type: txRow.type,
      status: txRow.status,
      amountPaise: String(txRow.amount_paise),
      currency: txRow.currency,
      merchantName: txRow.merchant_name,
      note: txRow.note,
      version: txRow.version,
      journalEntryId: journalEntry.id,
      createdAt: txRow.created_at,
    };

    await saveIdempotencyResponse({
      sequelize,
      transaction,
      recordId: claim.recordId,
      responseStatus: 201,
      responseBody,
    });

    return { statusCode: 201, body: responseBody, replayed: false };
  });
}

export async function reverseLedgerTransaction({ sequelize, userId, transactionId, reason }) {
  return sequelize.transaction(async (transaction) => {
    const [txRows] = await sequelize.query(
      `SELECT id, type, status, amount_paise, currency FROM transactions
       WHERE id = :transactionId AND user_id = :userId FOR UPDATE`,
      { replacements: { transactionId, userId }, transaction }
    );

    if (txRows.length === 0) {
      throw makeError(404, 'TRANSACTION_NOT_FOUND', 'Transaction not found');
    }
    const orig = txRows[0];
    if (orig.status === 'REVERSED') {
      throw makeError(409, 'ALREADY_REVERSED', 'Transaction has already been reversed');
    }

    const [[origEntry]] = await sequelize.query(
      `SELECT id FROM journal_entries WHERE transaction_id = :transactionId`,
      { replacements: { transactionId }, transaction }
    );

    const [origLines] = await sequelize.query(
      `SELECT ledger_account_id, debit_paise, credit_paise FROM journal_lines WHERE journal_entry_id = :entryId`,
      { replacements: { entryId: origEntry.id }, transaction }
    );

    const [[reversalTx]] = await sequelize.query(
      `INSERT INTO transactions (user_id, type, status, source, amount_paise, currency, note, reversal_of, confirmed_at)
       VALUES (:userId, 'REVERSAL', 'POSTED', 'MANUAL', :amountPaise, :currency, :reason, :origId, NOW())
       RETURNING id, type, status, amount_paise, currency, created_at`,
      {
        replacements: {
          userId,
          amountPaise: String(orig.amount_paise),
          currency: orig.currency,
          reason,
          origId: orig.id,
        },
        transaction,
      }
    );

    await sequelize.query(
      `UPDATE transactions SET status = 'REVERSED', version = version + 1, updated_at = NOW() WHERE id = :origId`,
      { replacements: { origId: orig.id }, transaction }
    );

    // Swap debits and credits for compensating reversal entry
    const reversedLines = origLines.map((l) => ({
      ledgerAccountId: l.ledger_account_id,
      debitPaise: String(l.credit_paise),
      creditPaise: String(l.debit_paise),
    }));

    const reversalEntry = await postJournalEntry({
      sequelize,
      transaction,
      userId,
      transactionId: reversalTx.id,
      postingKey: `rev:${orig.id}:${crypto.randomUUID()}`,
      description: `Reversal: ${reason}`,
      reversalOf: origEntry.id,
      lines: reversedLines,
    });

    return {
      id: reversalTx.id,
      reversalOf: orig.id,
      amountPaise: String(reversalTx.amount_paise),
      journalEntryId: reversalEntry.id,
    };
  });
}

export async function getWalletSummary({ sequelize, userId }) {
  const [[wallet]] = await sequelize.query(
    `SELECT id, currency, status FROM wallets WHERE user_id = :userId`,
    { replacements: { userId } }
  );

  const [accounts] = await sequelize.query(
    `SELECT fa.id, fa.account_type, fa.display_name, fa.is_default,
            COALESCE(ab.balance_paise, 0) AS balance_paise
     FROM financial_accounts fa
     LEFT JOIN ledger_accounts la ON la.financial_account_id = fa.id
     LEFT JOIN account_balances ab ON ab.ledger_account_id = la.id
     WHERE fa.user_id = :userId
     ORDER BY fa.is_default DESC, fa.created_at ASC`,
    { replacements: { userId } }
  );

  const totalBalancePaise = accounts.reduce((sum, a) => sum + BigInt(a.balance_paise), 0n);

  return {
    wallet,
    totalBalancePaise: totalBalancePaise.toString(),
    accounts: accounts.map((a) => ({
      id: a.id,
      accountType: a.account_type,
      displayName: a.display_name,
      isDefault: a.is_default,
      balancePaise: String(a.balance_paise),
    })),
  };
}
