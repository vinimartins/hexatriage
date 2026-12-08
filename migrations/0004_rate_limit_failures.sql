-- Contador de falhas de autenticação do Worker (lacuna L1 do modelo de ameaças).
-- Guarda apenas hash de rota+IP, janela e contagem; nunca o conteúdo da requisição.

CREATE TABLE IF NOT EXISTS rate_limit_failures (
  bucket TEXT PRIMARY KEY,
  window_start INTEGER NOT NULL,
  failures INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_rate_limit_failures_window
  ON rate_limit_failures (window_start);
