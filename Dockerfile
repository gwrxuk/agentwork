FROM node:20-slim

RUN apt-get update && apt-get install -y --no-install-recommends \
    git \
    python3 \
    python3-pip \
    python3-venv \
    make \
    gcc \
    g++ \
    curl \
    && rm -rf /var/lib/apt/lists/*

RUN git config --global user.email "agentwork@bot" && \
    git config --global user.name "AgentWork"

WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci

COPY . .
RUN npm run build

RUN mkdir -p /workspace

EXPOSE 3000

ENV WORKSPACE_DIR=/workspace
ENV NODE_ENV=production
ENV HOSTNAME=0.0.0.0

CMD ["npm", "start"]
