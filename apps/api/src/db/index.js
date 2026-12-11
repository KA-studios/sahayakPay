import { Sequelize } from 'sequelize';

export function createSequelize(databaseUrl) {
  const requiresSsl = /sslmode=require/i.test(databaseUrl || '');
  return new Sequelize(databaseUrl, {
    dialect: 'postgres',
    logging: false,
    ...(requiresSsl
      ? {
          dialectOptions: {
            ssl: {
              require: true,
              rejectUnauthorized: false,
            },
          },
        }
      : {}),
    pool: {
      max: 5,
      min: 0,
      acquire: 30000,
      idle: 10000,
    },
  });
}
