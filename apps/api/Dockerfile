FROM node:22-alpine AS base
WORKDIR /app

COPY package.json package-lock.json* ./
COPY packages/contracts/package.json ./packages/contracts/
COPY packages/validation/package.json ./packages/validation/
COPY apps/api/package.json ./apps/api/

RUN npm ci --workspace=@sahayakpay/api --workspace=@sahayakpay/contracts --workspace=@sahayakpay/validation --omit=dev

COPY packages/contracts ./packages/contracts
COPY packages/validation ./packages/validation
COPY apps/api ./apps/api

USER node
EXPOSE 5000
CMD ["node", "apps/api/src/server.js"]
