# Log de Integridade e Histórico de Esquema do Banco de Dados

Registro de migrações e atualizações estruturais do banco de dados (PostgreSQL/SQLite) do **Projeto Base**.

---

### [24/09/2026] - Criação Inicial do Esquema de Usuários e Autenticação
- **Tabelas Criadas:**
  - `users`: Armazena os usuários do sistema com criptografia Argon2id + Pepper.
  - `invites`: Gerenciamento de convites com tempo de expiração e role.
  - `password_reset_tokens`: Tokens seguros para redefinição de senha com validade de 24h.
  - `registration_verifications`: Verificação OTP de 6 dígitos via Brevo API para validação de e-mail.

---

### [24/09/2026] - Sistema de Backup Automático e Histórico (Backblaze B2 / S3)
- **Tabelas Criadas:**
  - `backup_schedules`: Armazena a rotina de agendamento automático de backups (`is_active`, `frequency`, `destination_folder`, `retention_max`, `last_run_at`, `next_run_at`, `updated_at`).
  - `backup_histories`: Histórico de dumps gerados, baixados, restaurados e importados (`filename`, `s3_key`, `file_size_bytes`, `backup_type`, `status`, `error_message`, `created_at`).
- **Script de Migração:** `backend/scripts/migrate_backup_tables.py`

---

### [27/10/2026] - Sistema de Monitoramento de Infraestrutura e Recursos do Servidor
- **Tabelas Criadas:**
  - `system_alert_configs`: Configurações de limites (RAM, CPU, Pool de Conexões), cooldown e webhook de alerta.
  - `system_peak_metrics`: Registro histórico de maiores picos de hardware e conexões nas últimas 24h.
  - `system_connection_histories`: Histórico horário de conexões ativas e ocupação do pool PostgreSQL.
- **Script de Migração:** `backend/scripts/migrate_infrastructure_tables.py`

---

### [10/11/2026] - Módulo HotWebinar (Lives Simuladas / Evergreen & Zero Storage)
- **Tabelas Criadas:**
  - `webinars`: Armazena as transmissões cadastradas pelo produtor (`id`, `user_id`, `title`, `slug`, `schedule_type`, `video_url`, `video_s3_key`, `duration_seconds`, `base_viewers`, `status`, `created_at`, `updated_at`). Projetado para zero consumo de HD local, com suporte a presigned URL do Backblaze B2 e CDNs externas.
  - `webinar_chat_messages`: Roteiro de comentários programados que surgem de forma sincronizada com o vídeo (`id`, `webinar_id`, `offset_seconds`, `author_name`, `message_text`, `is_moderator`, `created_at`).
  - `webinar_offers`: Oferta/pitch de alta conversão temporizado (`id`, `webinar_id`, `trigger_seconds`, `title`, `description`, `original_price`, `promo_price`, `button_text`, `checkout_url`, `countdown_seconds`, `initial_spots`, `created_at`).
- **Script de Migração:** `backend/scripts/migrate_webinar_tables.py`

---

### [10/11/2026] - Captura de Leads e Inscrições na Landing Page (HotWebinar)
- **Tabelas Criadas:**
  - `webinar_attendees`: Registra os leads inscritos na Landing Page (`id`, `webinar_id`, `name`, `email`, `phone`, `session_type`, `session_time`, `watch_time_seconds`, `clicked_offer`, `utm_source`, `utm_medium`, `utm_campaign`, `created_at`).
- **Script de Migração:** `backend/scripts/migrate_webinar_attendees.py`

---

### [11/11/2026] - Suporte a Logo Customizada da Transmissão (LiveFlow)
- **Tabela Afetada:** `webinars`
- **Nova Coluna:** `logo_url` (TEXT NULL) — URL da logomarca da transmissão enviada pelo produtor (Backblaze B2 ou link externo), exibida no topo da Landing Page de Inscrição e na Sala de Transmissão ao Vivo.
- **Script de Migração:** `backend/scripts/add_webinar_logo_column.py`

---

### [11/11/2026] - Customização dos Textos da Landing Page de Inscrição
- **Tabela Afetada:** `webinars`
- **Nova Coluna:** `landing_page_config` (JSON NULL) — Configurações e textos customizáveis da página de captura/inscrição (headline, descrição, bullets de benefícios, prova social e chamadas).
- **Script de Migração:** `backend/scripts/add_landing_page_config_column.py`

---

### [13/12/2026] - Painel de Auditoria da Plataforma (Saúde, SQL Profiler e UI Audit)
- **Tabela Criada:**
  - `system_health_audits`: Armazena histórico de auditorias manuais/agendadas (`trigger_type`, `status`, `triggered_by_user_id`, `duration_ms`, `error_count`, `warning_count`, `avg_db_query_ms`, `max_db_query_ms`, `total_sql_queries`, `issues_json`, `perf_metrics_json`, `created_at`).
- **Script de Migração:** `backend/scripts/migrate_system_audit_table.py`

---

### [14/12/2026] - Transcrição de Vídeo por IA na Tabela Webinars
- **Tabela Afetada:** `webinars`
- **Nova Coluna:** `video_transcript` (JSON NULL) — Armazena os segmentos de transcrição com timestamps (`start`, `end`, `text`) gerados via OpenAI Whisper para reutilização na criação de roteiros de chat com IA.
- **Script de Migração:** `backend/scripts/add_webinar_transcript_column.py`

---

### [11/11/2026] - Suporte a Reuniões ao Vivo via Google Meet (Tipo de Transmissão)
- **Tabela Afetada:** `webinars`
- **Novas Colunas:**
  - `transmission_type` (VARCHAR(50) DEFAULT 'recorded') — Tipo do evento: `'recorded'` (Live gravada/simulada) ou `'google_meet'` (Reunião ao vivo externa via Google Meet).
  - `meet_url` (TEXT NULL) — URL da sala da reunião do Google Meet (`https://meet.google.com/...`) para onde os inscritos são redirecionados após preencher o formulário da Landing Page.
- **Script de Migração:** `backend/scripts/add_webinar_transmission_type_column.py`

---

### [12/11/2026] - Sessão Única por Conta de Usuário (Invalidação Concorrente)
- **Tabela Afetada:** `users`
- **Nova Coluna:**
  - `active_session_id` (VARCHAR(100) NULL) — Identificador único (UUID) da sessão ativa do usuário. Ao realizar um novo login, o identificador é atualizado e o token emitido armazena essa `session_id`. Se uma sessão antiga tentar fazer requisições com um token divergente, é retornada a resposta HTTP 401 desconectando o dispositivo anterior imediatamente.
- **Script de Migração:** `backend/scripts/add_user_active_session_column.py`

---

### [24/11/2026] - Persistência e Histórico do Chat ao Vivo (LiveFlow Meet)
- **Tabela Criada:**
  - `meet_chat_messages`: Armazena o histórico completo do chat das reuniões ao vivo (`id`, `webinar_id`, `message_uid`, `channel` (`'general'`/`'admin'`), `author_name`, `author_phone`, `text`, `parent_uid`, `reactions` JSON, `created_at_ms`, `created_at`).
- **Script de Migração:** `backend/scripts/migrate_meet_chat_messages.py`






## 2026-12-14 — Minutagem do vídeo e respostas de moderador em `meet_chat_messages`
- **Tabela:** `meet_chat_messages`
- **Colunas adicionadas:** `video_offset_seconds INTEGER NULL`, `is_moderator BOOLEAN DEFAULT FALSE NOT NULL`
- **Auto-migração:** `backend/app/main.py` (`lifespan`)
- **Script:** `backend/scripts/add_meet_chat_offset_moderator_columns.py`

## 2026-12-14 — Retenção, Pinos e Suporte WhatsApp
- **Tabelas:** `webinars`, `webinar_offers`, `webinar_attendees`
- **Colunas adicionadas:** `webinars.retention_pins JSON`, `webinar_offers.support_whatsapp_number VARCHAR(30)`, `webinar_offers.support_whatsapp_message VARCHAR(500)`, `webinar_attendees.clicked_support_whatsapp BOOLEAN DEFAULT FALSE NOT NULL`
- **Auto-migração:** `backend/app/main.py` (`lifespan`)
- **Script:** `backend/scripts/add_retention_and_support_columns.py`

## 2026-12-14 — Curva Dinâmica de Audiência em `webinars`
- **Tabela:** `webinars`
- **Colunas adicionadas:** `peak_viewers INTEGER NULL`, `peak_minute INTEGER NULL`
- **Auto-migração:** `backend/app/main.py` (`lifespan`)
- **Script:** `backend/scripts/20261214_add_audience_curve_columns.py`

## 2026-12-14 — Sala de Replay e Engajamento Interativo em `webinars`
- **Tabela:** `webinars`
- **Colunas adicionadas:** `replay_enabled BOOLEAN DEFAULT FALSE NOT NULL`, `replay_expires_at TIMESTAMP NULL`, `engagement_config JSON NULL`
- **Auto-migração:** `backend/app/main.py` (`lifespan`)
- **Script:** `backend/scripts/20261214_add_replay_and_engagement_columns.py`

## 2026-12-14 — Cronômetro Regressivo na Oferta em `webinar_offers`
- **Tabela:** `webinar_offers`
- **Colunas adicionadas:** `countdown_label VARCHAR(120) DEFAULT 'Bônus especial expira em'`, `hide_when_expired BOOLEAN DEFAULT FALSE NOT NULL`
- **Auto-migração:** `backend/app/main.py` (`lifespan`)
- **Script:** `backend/scripts/20261214_add_offer_countdown_columns.py`

## 2026-12-14 — Escassez Dinâmica na Oferta em `webinar_offers`
- **Tabela:** `webinar_offers`
- **Colunas adicionadas:** `min_spots INTEGER DEFAULT 2 NOT NULL`, `spots_schedule JSON NULL`
- **Auto-migração:** `backend/app/main.py` (`lifespan`)
- **Script:** `backend/scripts/20261214_add_offer_scarcity_columns.py`


### 14/12/2026 — Webhooks de Saída Comportamentais por Webinar
- **Tabelas:** `webinars`, `webinar_attendees`
- **Colunas adicionadas:**
  - `webinars.webhook_config` (`JSON`, nullable) — URL, secret opcional, status ativo e lista de eventos marcados.
  - `webinar_attendees.fired_webhook_events` (`JSON`, nullable) — registro de eventos já disparados para evitar duplicidade.
- **Auto-migração:** incluída no startup de `backend/app/main.py`.
- **Script:** `backend/scripts/20261214_add_webhook_columns.py`
