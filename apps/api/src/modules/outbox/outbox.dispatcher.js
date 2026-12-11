/**
 * Non-blocking in-process outbox dispatcher (ARCHITECTURE_DECISIONS.md Sec 6).
 * Claims pending outbox_events and dispatches in-app notifications safely.
 */
export async function dispatchPendingOutbox(sequelize, limit = 20) {
  return sequelize.transaction(async (transaction) => {
    const [events] = await sequelize.query(
      `SELECT id, aggregate_type, aggregate_id, event_type, payload
       FROM outbox_events
       WHERE status = 'PENDING' AND (locked_until IS NULL OR locked_until < NOW())
       ORDER BY created_at ASC
       LIMIT :limit
       FOR UPDATE SKIP LOCKED`,
      { replacements: { limit }, transaction }
    );

    let publishedCount = 0;
    for (const evt of events) {
      if (evt.event_type === 'TRANSACTION_POSTED' && evt.payload?.userId) {
        await sequelize.query(
          `INSERT INTO notifications (user_id, channel, title, body)
           VALUES (:userId, 'IN_APP', 'Transaction Recorded', :body)`,
          {
            replacements: {
              userId: evt.payload.userId,
              body: `Recorded ${evt.payload.type} of ${evt.payload.amountPaise} paise.`,
            },
            transaction,
          }
        );
      }

      await sequelize.query(
        `UPDATE outbox_events SET status = 'PUBLISHED', published_at = NOW() WHERE id = :id`,
        { replacements: { id: evt.id }, transaction }
      );
      publishedCount += 1;
    }

    return publishedCount;
  });
}
