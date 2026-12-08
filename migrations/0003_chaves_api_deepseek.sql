-- Adiciona "deepseek" ao cofre de chaves por tenant.
-- O código já suporta DeepSeek via BYOK (src/adapters/llm/deepseekProvider.ts),
-- mas o CHECK da migração 0002 só permitia anthropic e openai.
-- SQLite não altera CHECK no lugar: recria a tabela preservando os registros.

CREATE TABLE IF NOT EXISTS chaves_api_novo (
  tenant_id TEXT NOT NULL,
  provider TEXT NOT NULL CHECK (provider IN ('anthropic', 'openai', 'deepseek')),
  iv TEXT NOT NULL,
  tag TEXT NOT NULL,
  ciphertext TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  PRIMARY KEY (tenant_id, provider)
);

INSERT OR IGNORE INTO chaves_api_novo (tenant_id, provider, iv, tag, ciphertext, updated_at)
SELECT tenant_id, provider, iv, tag, ciphertext, updated_at FROM chaves_api;

DROP TABLE chaves_api;

ALTER TABLE chaves_api_novo RENAME TO chaves_api;
