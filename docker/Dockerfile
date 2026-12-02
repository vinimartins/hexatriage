FROM node:22-alpine

RUN npm install --global --no-audit --no-fund tsx@4.21.0

WORKDIR /opt/hexaflow
COPY cli/hexaflow.ts ./cli/hexaflow.ts
COPY src/oss ./src/oss

WORKDIR /repo
ENTRYPOINT ["tsx", "/opt/hexaflow/cli/hexaflow.ts"]
