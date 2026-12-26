FROM golang:1.25-bookworm AS go
WORKDIR /src
COPY go.mod go.sum ./
RUN go mod download
COPY . .
RUN CGO_ENABLED=0 go build -trimpath -o /server ./cmd/server

FROM gcr.io/distroless/static-debian12:nonroot AS api
WORKDIR /app
COPY --from=go /server /server
COPY --from=go /src/db ./db
ENTRYPOINT ["/server"]
CMD ["serve"]

FROM node:24-bookworm-slim AS node
WORKDIR /web
COPY web/package*.json ./
RUN npm install --no-audit
COPY web/ .
RUN mkdir -p public && PAYLOAD_SECRET="$(node -p 'require("crypto").randomBytes(32).toString("hex")')" npm run build

FROM node:24-bookworm-slim AS web
WORKDIR /web
ENV NODE_ENV=production HOSTNAME=0.0.0.0 PORT=3000
COPY --from=node --chown=node:node /web/.next/standalone ./
COPY --from=node --chown=node:node /web/.next/static ./.next/static
COPY --from=node --chown=node:node /web/public ./public
USER node
CMD ["node","server.js"]
