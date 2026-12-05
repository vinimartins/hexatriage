-- Chaves de API cifradas por tenant (cofre). Guarda somente o texto cifrado: a chave-mestra fica fora do banco.
CREATE TABLE IF NOT EXISTS chaves_api (
  tenant_id TEXT NOT NULL,
  provider TEXT NOT NULL CHECK (provider IN ('anthropic', 'openai')),
  iv TEXT NOT NULL,
  tag TEXT NOT NULL,
  ciphertext TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  PRIMARY KEY (tenant_id, provider)
);
