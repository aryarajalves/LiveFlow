# 🚀 Planejamento de Implementação: Clone HotWebinar (Live Gravada / Evergreen)

Este documento mapeia todos os tópicos e fases necessários para o desenvolvimento completo da plataforma de webinars com suporte a **Live Simulada (Evergreen / Automated Webinar)**, aproveitando a base técnica já configurada no projeto (FastAPI + React/Vite + PostgreSQL + Docker).

---

## 📌 Visão Geral do Produto
O objetivo principal é permitir que criadores de conteúdo e infoprodutores transmitam vídeos gravados como se fossem transmissões ao vivo de alta conversão, simulando toda a atmosfera de um evento em tempo real:
* Relógio sincronizado com o servidor (sem controle de pause/seek pelo usuário).
* Chat dinâmico com comentários roteirizados e orgânicos.
* Contador de espectadores com curva de audiência realista.
* Ofertas/CTAs programados para aparecer exatamente no momento do pitch.
* Enquetes interativas com contagem de votos simulada.

---

## 🗂️ Fases de Desenvolvimento

```
├── Fase 1: Modelagem de Dados & Banco de Dados (Backend)
├── Fase 2: Motor de Sincronização e Linha do Tempo (Core Sync Engine)
├── Fase 3: Player de Vídeo Customizado & Proteção Anti-Skip
├── Fase 4: Chat Dinâmico Simulado & Híbrido
├── Fase 5: Ofertas, CTAs e Escassez Temporizada (Pitch Engine)
├── Fase 6: Contador de Espectadores & Enquetes Interativas
├── Fase 7: Páginas Públicas do Funil (Captura, Espera e Sala de Live)
├── Fase 8: Painel Administrativo do Produtor (Dashboard e Configurações)
├── Fase 9: Métricas, Retenção & Integrações de Vendas
└── Fase 10: Testes Unitários e Validação de Qualidade
```

---

## 📋 Detalhamento dos Tópicos

### Fase 1: Modelagem de Dados & Banco de Dados (Backend)
- [ ] **Tabela `webinars`**:
  - `id`, `user_id` (proprietário), `title`, `slug`, `description`
  - `video_url` (HLS/m3u8, MP4, Bunny.net, Cloudflare, Vimeo/YouTube não listado)
  - `duration_seconds` (duração total da transmissão)
  - `type` (`evergreen_recurring`, `just_in_time`, `instant`, `scheduled_fixed`)
  - `status` (`draft`, `published`, `archived`)
  - `settings` (autoplay, mostrar contagem de público, permitir chat real, tema de cores)
- [ ] **Tabela `webinar_schedules`**:
  - Configuração de recorrência (dias da semana, horários específicos como 20:00).
  - Intervalos *Just-in-Time* (ex: a cada 15 minutos).
- [ ] **Tabela `webinar_chat_messages`**:
  - `webinar_id`, `timestamp_offset` (segundo exato de exibição, ex: `930` para 15m30s)
  - `author_name`, `author_avatar`, `message_text`, `is_moderator`
- [ ] **Tabela `webinar_offers`**:
  - `webinar_id`, `trigger_timestamp` (quando a oferta surge)
  - `title`, `description`, `price_original`, `price_promotional`, `checkout_url`, `button_text`
  - `countdown_seconds` (tempo de duração da oferta/escassez)
  - `fake_stock_enabled`, `initial_spots`, `min_spots`
- [ ] **Tabela `webinar_polls` & `webinar_poll_options`**:
  - Perguntas e alternativas disparadas em momentos específicos do vídeo com contagem de votos.
- [ ] **Tabela `webinar_attendees`**:
  - Inscrições de leads: `name`, `email`, `phone`, `session_date`, `watch_time_seconds`, `clicked_offer`.

---

### Fase 2: Motor de Sincronização e Linha do Tempo (Core Sync Engine)
- [ ] **Cálculo de Sincronização via Servidor (Master Clock)**:
  - Endpoint que retorna o segundo atual exato do vídeo com base no horário de início da sessão agendada.
  - Se a sessão começou às 20:00 e o usuário entra às 20:12:30, o backend informa que o vídeo deve iniciar em `750` segundos.
  - Tratamento de término: se o tempo atual > duração do vídeo, exibir estado de "Transmissão Finalizada" ou redirecionar para replay/checkout.
- [ ] **Regras de Sessão**:
  - *Just-In-Time*: calcular a próxima sessão arredondada (ex: se são 14:07 e o ciclo é de 15 min, a próxima é 14:15).
  - *Instantânea*: o relógio inicia no momento que o lead clica em "Entrar".
  - *Recorrente*: agenda fixa (ex: Terça às 20h).

---

### Fase 3: Player de Vídeo Customizado & Proteção Anti-Skip
- [ ] **Interface do Player Blindado**:
  - Desativação total da barra de progresso (timeline invisível ou bloqueada).
  - Bloqueio de atalhos de teclado (barra de espaço para pausar, setas para avançar/voltar, teclas 1-9).
  - Desativação de clique com botão direito (Menu de contexto desativado para ocultar salvar vídeo/inspecionar player).
  - Desativação de controles de velocidade (reprodução estrita em 1.0x).
- [ ] **Bypass de Autoplay com Áudio Bloqueado**:
  - Início com vídeo mutado automaticamente para respeitar políticas dos navegadores.
  - Overlay chamativo centralizado e animado: *"Sua transmissão começou! Clique aqui para ativar o som e entrar na sala"*.
- [ ] **Persistência ao Atualizar (F5)**:
  - Ao recarregar a página, recalcular o timestamp atual instantaneamente e continuar a reprodução do ponto exato sem reiniciar.
- [ ] **Suporte a Múltiplos Formatos de Vídeo**:
  - HLS (`.m3u8`) com suporte a chunks para proteger a URL original do vídeo.
  - MP4 direto, Bunny.net Stream, Cloudflare Stream ou embeds limpos.

---

### Fase 4: Chat Dinâmico Simulado & Híbrido
- [ ] **Renderizador de Roteiro de Chat**:
  - Leitura das mensagens cadastradas e inserção no feed conforme o `currentTime` do vídeo alcança o `timestamp_offset`.
  - Mecanismo de *Jitter* (variação aleatória de 1 a 4 segundos) para que mensagens programadas para o mesmo instante cheguem espaçadas e pareçam naturais.
- [ ] **Suporte a Mensagens do Participante Real**:
  - O usuário logado pode enviar mensagens que aparecem imediatamente no feed dele com badge visual.
- [ ] **Auto-Scroll Inteligente**:
  - Scroll automático com rolagem suave descendo para a mensagem mais recente.
  - Pausa de auto-scroll se o usuário rolar para cima para ler mensagens antigas, com botão "Ver novas mensagens".

---

### Fase 5: Ofertas, CTAs e Escassez Temporizada (Pitch Engine)
- [ ] **Disparo Automatizado da Oferta**:
  - No segundo exato configurado pelo produtor, o card da oferta aparece na lateral ou abaixo do vídeo com animação de destaque.
- [ ] **Gatilhos de Urgência**:
  - Cronômetro regressivo na oferta sincronizado com o tempo restante da transmissão.
  - Efeito de decremento dinâmico de vagas (*"Restam apenas 12 vagas... 9 vagas... 4 vagas"*).
- [ ] **Rastreamento de Conversão**:
  - Registro de clique no botão de compra atrelado ao cadastro do lead para métricas de conversão.

---

### Fase 6: Contador de Espectadores & Enquetes Interativas
- [ ] **Curva de Espectadores Orgânica**:
  - Curva configurável: público inicial, rampa de crescimento, pico e declínio suave.
  - Variação randômica periódica (a cada 4-8 segundos adiciona ou subtrai entre 1 e 6 espectadores para criar movimentação real).
- [ ] **Enquetes ao Vivo Simuladas (Polls)**:
  - Pop-up com pergunta no segundo planejado.
  - Ao votar, os resultados abrem em tempo real com porcentagens e volume de votos simulados subindo.

---

### Fase 7: Páginas Públicas do Funil (Frontend)
- [ ] **Página de Registro / Inscrição**:
  - Formulário de captura (Nome, E-mail, WhatsApp).
  - Seletor de data/horário (se aplicável) ou contador de sessão Just-In-Time.
- [ ] **Sala de Espera (Pre-live Countdown)**:
  - Contagem regressiva para abertura da transmissão.
  - Verificação de som/vídeo e botão de entrada quando o cronômetro zera.
- [ ] **Sala de Transmissão Oficial**:
  - Layout profissional responsivo (desktop e mobile).
  - Player principal com suporte a tela cheia.
  - Coluna lateral de chat e área inferior para banners e CTAs.
- [ ] **Página de Replay (Opcional)**:
  - Modo pós-evento liberando replay completo ou versão gravada com controles.

---

### Fase 8: Painel Administrativo do Produtor (Dashboard)
- [ ] **Gestor de Webinars**:
  - Criação de novos eventos, upload de thumbnail, seleção da fonte de vídeo e duração.
- [ ] **Editor Visual de Linha do Tempo do Chat**:
  - Interface para adicionar mensagens com facilidade indicando minutagem (`MM:SS`), nome e texto.
  - Importação em massa de mensagens via arquivo CSV ou texto roteirizado.
- [ ] **Configurador de Ofertas**:
  - Definição do segundo do pitch, upload de imagem do produto, links de checkout e personalização de cores.
- [ ] **Configurador da Audiência (Viewer Curve)**:
  - Parâmetros fáceis de preencher (mínimo, pico e variação média).

---

### Fase 9: Métricas, Retenção & Integrações de Vendas
- [ ] **Relatório de Retenção de Audiência**:
  - Gráfico de retenção mostrando em qual minuto os leads mais abandonaram o vídeo.
- [ ] **Lista de Leads e Participação**:
  - Exportação de contatos com métricas individuais (quanto tempo assistiu, se viu o pitch, se clicou no checkout).
- [ ] **Webhooks de Venda & Notificação**:
  - Disparo de webhooks ao bater metas ou sincronização com plataformas de vendas (Kiwify, Hotmart) e automação de mensagens (WhatsApp).

---

### Fase 10: Testes Unitários e Validação de Qualidade
- [ ] **Backend (Pytest)**:
  - Testes do cálculo temporal do master clock (sessão Just-in-Time, recorrente e instantânea).
  - Testes de CRUD de webinars, rotas de chat, ofertas e registro de participantes.
- [ ] **Frontend (Vitest)**:
  - Teste do player sem controles e bloqueios de atalho de teclado.
  - Teste de renderização do chat sincronizado e ordenação temporal.
  - Teste de exibição do card de oferta no segundo correto.

---

> 💡 **Próxima Ação Sugerida:** Iniciar pela **Fase 1 (Modelagem de Dados)** e **Fase 2 (Sincronização do Master Clock)**, criando os modelos no PostgreSQL e as rotas básicas do backend com seus respectivos testes unitários.
