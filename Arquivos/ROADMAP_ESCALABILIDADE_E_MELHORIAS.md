# Roadmap Futuro — Escalabilidade, Lançamentos em Massa e Testes (HotWebinar / LiveFlow)

Este documento reúne todas as ideias, melhorias de arquitetura, estratégias de economia e planos de testes discutidos para escalar o **HotWebinar / LiveFlow** de reuniões pequenas até mega lançamentos com **1.000, 5.000, 10.000 e 30.000+ participantes simultâneos**.

---

## 🎯 1. Modo "Live de Lançamento" (Palco + Plateia) — Economia e Escala

Em grandes lançamentos, **não faz sentido** usar grade de câmeras WebRTC para todo mundo (custo de banda, CPU/RAM e dinheiro dispara). O modelo ideal separa quem apresenta de quem assiste:

- [ ] **Seletor de formato na criação do evento:**
  - `Webinar Gravado (Evergreen / Just-in-Time)` *(já existente)*
  - `Reunião / Mentoria ao Vivo` *(todos podem abrir câmera/mic — P2P ou LiveKit SFU)*
  - `Live de Lançamento (Palco + Plateia)` *(alta escala e baixo custo)*
- [ ] **Separação estrita de permissões (Palco vs. Plateia):**
  - **Palco Fixo (Admin / Super Admin / Convidados de bastidores):** recebem token do LiveKit com `can_publish=True` (câmera, microfone e compartilhamento de tela liberados).
  - **Plateia (espectadores):** entram **sem** câmera, **sem** microfone e **sem** compartilhamento de tela (botões desabilitados/ocultos no frontend e bloqueio garantido por token/backend), economizando tráfego, servidor e dinheiro.
  - **Entre 10 e ~300 espectadores (opção intermediária no LiveKit):** plateia pode assistir direto no LiveKit com token `can_publish=False` (somente `can_subscribe=True`), sem liberar câmera/mic/tela.
- [ ] **Mecânica "Levantar a mão → Subir ao Palco":**
  - Participante da plateia clica em **Levantar a mão (`✋`)** para entrar na fila.
  - Admin aprova → backend emite token temporário do LiveKit (`can_publish=True`) só para aquela pessoa, que sobe ao palco em baixa latência (`< 300ms`).
  - Ao terminar a fala, Admin clica em **Retornar à plateia** → revoga a permissão de publicação e o espectador volta para o modo plateia.
- [ ] **LiveKit Egress + Streaming HLS / LL-HLS via CDN (para 1.000 a 30.000+ pessoas):**
  - Subir serviço **LiveKit Egress** (compõe vídeo do palco em stream único na nuvem sem depender de OBS local).
  - **Caminho White-label:** Egress envia via RTMP/HLS para CDN de vídeo (**Bunny Stream**, **Cloudflare Stream**, **AWS IVS** ou **Mux**) e a plateia assiste via player **HLS / LL-HLS** (atraso de apenas ~2–4s, escala quase infinita e custo muito menor que WebRTC puro).
  - **Caminho Econômico (Custo R$ 0 de banda de vídeo):** Egress transmite via RTMP para uma live **Não-listada no YouTube**, mantendo a sala do HotWebinar (chat, ofertas, botões e layout) ao redor do player.
  - **Gravação profissional no servidor:** usar o LiveKit Egress para salvar o MP4 final direto no **Backblaze B2** (sem depender do navegador do apresentador), pronto para virar Webinar Evergreen depois.
- [ ] **Transbordo automático de segurança (opcional):**
  - Caso uma reunião comum ultrapasse um limite configurado (ex.: 100 pessoas), acionar Egress automaticamente para novos entrantes assistirem via HLS sem derrubar quem já está no palco.

---

## 🧪 2. Testes de Carga e Escala com Grafana k6 e `pgbench`

Antes de qualquer lançamento real, simular centenas/milhares de usuários fictícios de forma automatizada e gratuita:

- [ ] **Criar suíte de testes de carga com Grafana k6 (`scripts/load-test-k6.js`):**
  - Ferramenta 100% gratuita e local (sem cadastro em site), rodando com painel visual em tempo real (`$env:K6_WEB_DASHBOARD="true"` → `http://localhost:5665`).
  - Simular o fluxo real do disparo no WhatsApp ("efeito manada"):
    1. Abertura em massa da landing page (`GET /api/v1/webinars/public/{slug}/landing`) e sync (`GET /sync`).
    2. Inscrições fictícias (`POST /api/v1/webinars/public/{slug}/register`).
    3. Conexões simultâneas no WebSocket (`ws://.../api/v1/webinars/public/{slug}/ws`) enviando mensagens de chat e reações.
  - Configurar `thresholds` de aprovação (ex.: `http_req_failed < 1%`, `p(95) < 500ms`) e log detalhado (`console.error` / `--http-debug="full"`) para capturar qualquer erro `4xx`/`5xx`.
  - Sempre executar contra ambiente/webinar de teste e de uma máquina externa à VPS testada.
- [ ] **Teste comparativo de banco com `pgbench`:**
  - Rodar `pgbench` com 200–500 clientes simultâneos comparando conexão direta (`5432`) vs. **PgBouncer ativo (`USE_PGBOUNCER=true` na porta `6432`)**.
  - Monitorar durante os testes:
    - `docker stats` (CPU e RAM dos containers)
    - `SELECT state, count(*) FROM pg_stat_activity GROUP BY state;` no PostgreSQL
    - `SHOW POOLS;` no PgBouncer (clientes ativos, conexões reais no banco e fila FIFO)
    - Painel de **Infraestrutura** do próprio HotWebinar.

---

## ⚡ 3. Cache, Filas e WebSockets em Alta Escala (Redis + Realtime)

- [ ] **Camada de Cache com Redis (opcional com fallback automático, padrão `REDIS_URL`):**
  - Cachear endpoints públicos de leitura repetida (`/public/{slug}/landing`, `/public/{slug}/sync` e histórico recente do chat) com `TTL` curto e invalidação imediata ao editar/excluir o webinar.
  - Reaproveitar como referência a implementação de Redis Pub/Sub já validada no projeto irmão `Area de Membros - Alunos`.
- [ ] **WebSocket distribuído para múltiplas réplicas do backend:**
  - Integrar **Redis Pub/Sub** no `MeetingSignalingManager` para liberar `replicas > 1` no `docker/docker-compose-producao.yml` (hoje travado em `replicas: 1` por manter estado em memória).
- [ ] **Otimização de eventos WebSocket para plateias grandes:**
  - No modo plateia, **não enviar** a lista completa `existing_peers` nem eventos `peer_joined`/`peer_left` para milhares de espectadores (evitar custo $O(N^2)$); enviar apenas o contador numérico de participantes ao vivo.
  - Implementar **agrupamento (*batching*)** de mensagens de chat e reações flutuantes a cada ~500ms–1s (e avaliar uso do `DataChannel` do LiveKit para reações puramente efêmeras).
- [ ] **Fila assíncrona + Bulk Insert no PostgreSQL:**
  - Nos picos de disparo do WhatsApp, enfileirar inscrições (`/register`) e mensagens de chat em fila no Redis e gravar no PostgreSQL em lotes (*bulk insert*) via worker.
- [ ] **Servidor Realtime dedicado para 10.000–30.000+ WebSockets:**
  - Avaliar substituição/extensão do WebSocket em Python por **Centrifugo** (em Go) + Redis para sustentar dezenas de milhares de conexões WebSocket simultâneas com baixo consumo de RAM.

---

## 🌐 4. CDN para Frontend e Vídeos Gravados (Evergreen)

- [ ] **Cloudflare (plano gratuito) na frente do domínio em produção:**
  - Proxy ativado no DNS para cache de arquivos estáticos (HTML/JS/CSS), ocultação do IP real da VPS, SSL automático e proteção contra DDoS (compatível com WebSockets).
- [ ] **CDN na frente dos vídeos do Backblaze B2 (`BACKBLAZE_CDN_URL`):**
  - Configurar Cloudflare ou Bunny.net (*Bandwidth Alliance*) apontando para o bucket B2 para reduzir latência no Brasil e economizar banda de saída.
- [ ] **Streaming HLS adaptativo para vídeos Evergreen:**
  - Avaliar entrega em HLS (`.m3u8` + `.ts`) nos webinars gravados para abertura instantânea e troca automática de resolução (360p/720p/1080p) no 4G.

---

## 🛡️ 5. Segurança e Blindagem Pré-Lançamento

- [ ] **Blindar autorização de cargos no WebSocket (`backend/app/api/v1/endpoints/webinars.py`):**
  - Validar `is_peer_super_admin` / `is_peer_moderator` no servidor também para os eventos `admin_role` e `transfer_super_admin` (impedindo forjamento de pacotes JSON por participantes comuns), com testes unitários dedicados.
- [ ] **Rate Limiting nas rotas públicas críticas:**
  - Aplicar limites de taxa (`slowapi`) em `/login`, `/public/{slug}/register`, `/public/{slug}/chat` e `/public/{slug}/livekit-token`.
- [ ] **Auditoria automatizada de vulnerabilidades:**
  - Rodar **OWASP ZAP** (via Docker contra `http://localhost:9080/api/v1/openapi.json`), **Bandit** (análise estática Python) e `python scripts/audit_security.py` (`pip-audit` + `npm audit`).
  - Expandir testes no `pytest` para inputs maliciosos (SQL Injection, XSS em campos de texto/URLs como `logo_url`/`checkout_url`, e tentativas de escalonamento de privilégio).

---

## 🏗️ 6. Infraestrutura, Resiliência e Armadilhas de Escala (Pré-Lançamento)

- [ ] **Separar API, Scheduler e Worker usando a mesma imagem Docker (`hotwebinar:backend`):**
  - `backend` (API): escalar com `replicas: N` e `ENABLE_SCHEDULER=false` (só atende HTTP/WebSockets).
  - `scheduler` (Cron): container dedicado com **`replicas: 1`** e `ENABLE_SCHEDULER=true` para não duplicar backups (`APScheduler`) nem jobs agendados.
  - `worker` (Fila): container dedicado escalável (`replicas: N` e/ou mais CPU/RAM) para consumir tarefas pesadas da fila.
- [ ] **Limitar histórico inicial do chat (`meet_chat_service.py` + Frontend):**
  - Trocar `.all()` sem limite por carregamento das **últimas 100–200 mensagens** na entrada/F5 (evita JSON gigante e estouro de RAM com 20.000+ mensagens).
  - Limitar a janela de mensagens renderizadas no DOM do React para manter fluidez em celulares simples.
- [ ] **Ajustar limites do Linux (`ulimit`) e do Traefik para WebSockets:**
  - Aumentar limite de *file descriptors* (`ulimit -n 65535`) nos containers/host para não bater no teto padrão de 1.024 conexões simultâneas.
  - Revisar timeouts e limites de conexões WebSocket no Traefik (`docker/docker-compose-producao.yml`).
- [ ] **Reconexão de WebSocket com Backoff Exponencial + Jitter:**
  - Sortear um atraso aleatório progressivo (ex.: 1s–15s) no frontend ao reconectar após queda ou deploy, evitando *Thundering Herd* (milhares de clientes reconectando no mesmo milissegundo).
- [ ] **Tuning do PostgreSQL para a RAM real da VPS:**
  - Ajustar `shared_buffers` (~25% da RAM), `effective_cache_size` (~50–70%), `work_mem` e `max_connections` (saindo do padrão conservador de fábrica `128MB`).
- [ ] **Healthchecks, Rolling Updates (Zero-Downtime) e Stateless:**
  - Adicionar `healthcheck` usando `/health` no `docker/docker-compose-producao.yml` para o Traefik remover réplicas travadas e fazer deploy sem derrubar usuários.
  - Garantir containers 100% *stateless* (sem depender de disco local da máquina) para escalar horizontalmente entre múltiplos nós.
- [ ] **Servidor TURN via TLS (porta 443) + Observabilidade ao vivo:**
  - Configurar TURN TLS no LiveKit para evitar "tela preta" em redes corporativas e 4G restritivas.
  - Integrar **Sentry** (rastreamento de erros JS/Python em tempo real) e **Prometheus + Grafana** (métricas contínuas de CPU, RAM, latência e erros `5xx` durante a live).

---

## ✅ Já Implementado Nesta Sessão (Base Preparada)

- [x] **Eliminado vazamento/retenção de conexões PostgreSQL no WebSocket (`/public/{slug}/ws`):** removido `Depends(get_db)` de longa duração; consultas e gravações agora usam sessões curtas (`open_db_session`) via `asyncio.to_thread(...)` ([database.py](../backend/app/core/database.py), [webinars.py](../backend/app/api/v1/endpoints/webinars.py), [test_websocket_db_pool.py](../backend/tests/test_websocket_db_pool.py)).
- [x] **Suporte opcional ao PgBouncer:** chave liga/desliga `USE_PGBOUNCER=false` (padrão) e `PGBOUNCER_DATABASE_URL`, mantendo backups (`pg_dump`) e migrações (`direct_engine`) sempre na conexão direta com o PostgreSQL ([config.py](../backend/app/core/config.py), [database.py](../backend/app/core/database.py), [docker-compose-pgbouncer.yml](../docker/docker-compose-pgbouncer.yml), [test_pgbouncer.py](../backend/tests/test_pgbouncer.py)).
- [x] **CORS restrito à URL oficial do Frontend:** adicionada variável `FRONTEND_URL` aplicada no `CORSMiddleware` do FastAPI ([config.py](../backend/app/core/config.py), [main.py](../backend/app/main.py), [test_cors.py](../backend/tests/test_cors.py)).
