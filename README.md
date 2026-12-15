# LiveFlow

Plataforma de webinars perpétuos e lives simuladas (Evergreen & Just-in-Time), reuniões ao vivo WebRTC, **FastAPI (Backend)**, **React + Vite (Frontend)**, banco de dados **PostgreSQL**, integração de **Backups em Nuvem (Backblaze B2 / S3)** e **Gerenciamento de Logs de Contêineres** orquestrados via **Docker**.

- **Repositório Oficial:** `https://github.com/aryarajalves/LiveFlow.git`
- **Versão Corrente:** `0.0.3`

---

## ✨ Principais Funcionalidades

- 🔴 **Lives Simuladas & Evergreen (LiveFlow)**: Reprodução de lives gravadas com sincronização temporal via servidor, curva realista de audiência (inicial, pico por minuto e queda suave), chat dinâmico simulado com IA (transcrição Whisper + roteiro + etapas de retenção + chuva de palmas com nomes), **Retenção & Funil** (com marcador visual da oferta, filtros por status e ordenação), **Sala de Replay** com expiração, **Engajamento Interativo** (enquetes, handouts com upload até 25 MB, reações flutuantes, anúncio fixado no topo do chat e redirecionamento automático pós-live), **Bloqueio de Reentrada & Controle de Horários (BRT)**, **Webhooks de Saída Comportamentais** (6 eventos para Zapier/n8n/Make), **Pixels & Rastreamento por Etapa** (Meta Pixel, GTM e TikTok Pixel), **Agrupamento de Leads** e ofertas temporizadas com cronômetro regressivo e escassez dinâmica.
- 📹 **Reuniões ao Vivo Integradas (LiveFlow Meet)**: Videoconferência ao vivo ponto-a-ponto/malha com WebRTC e LiveKit SFU, suporte a múltiplos participantes, moderação de administradores, **Destaque de Participantes no Palco (Spotlight)**, **Injeção de Vídeos Gravados Sincronizada**, levantamento de mãos com fila de espera, controle centralizado de microfones, supressor de ruído inteligente por inteligência acústica, **Botão de Pânico** e encerramento seguro com fechamento de aba do navegador.
- 🔐 **Sessão Única por Conta de Usuário**: Restrição estrita a 1 usuário logado por conta simultaneamente. Ao efetuar login em novo dispositivo, a sessão anterior é invalidada em tempo real com notificação de segurança e logout imediato.
- 👥 **Gestão de Usuários e Convites**:
  - **Criação Manual Direta de Contas:** Criação direta de contas pelo Super Admin sem necessidade de link de convite, com checklist visual em tempo real de requisitos de senha forte e proteção contra preenchimento automático indevido do navegador;
  - **Convites Expiráveis:** Criação de convites com link expirável, redefinição de senha e gestão de permissões;
  - Edição de perfis e exclusão em massa com popup de confirmação centralizado e seguro.
- 💾 **Backup Automático & Manual no S3**:
  - Geração de dumps compactados (`.dump.gz`) do PostgreSQL;
  - Suporte a nomes customizados de backup com timestamp no **Horário Oficial de Brasília (UTC-3)**;
  - Renomeação de backups existentes diretamente no S3/B2 e banco de dados;
  - Agendador automático periódico (APScheduler) com política de retenção FIFO configurável;
  - Restauração de banco de dados e download seguro.
- 🖥️ **Gerenciamento Avançado de Logs**:
  - Visualização em tempo real dos logs dos contêineres Docker da aplicação (`hotwebina-backend` e `hotwebina-frontend`) via socket Unix nativo;
  - Timestamps padronizados automaticamente no **Horário de Brasília (America/Sao_Paulo - UTC-3)** para todos os contêineres;
  - **Filtro por Data e Horário:** Seleção de dias específicos e janelas horárias com resgate histórico via `since` e `until` da Docker API;
  - **Classificação Visual e Separação por Tipo:** Filtros rápidos com contadores e badges coloridos (`Todos`, `Info`, `Avisos`, `Erros`, `HTTP 2xx/3xx/4xx/5xx`);
  - Busca e filtro textual dinâmico, seletor de quantidade de linhas (`--tail`), auto-refresh a cada 4s e botão de cópia de logs formatados.
- ⚡ **Infraestrutura & Recursos do Servidor**:
  - **Recursos do Servidor (RAM & CPU):** Monitoramento em tempo real de memória RAM do VPS, processo da API, vCPUs, taxa de utilização de CPU e histórico de picos máximos nas últimas 24h;
  - **Conexões & Banco (PostgreSQL):** Medição de conexões ativas simultâneas, capacidade total do pool SQLAlchemy (base + overflow), conexões ociosas e histórico de picos por hora no Horário Oficial de Brasília (UTC-3);
  - **Central de Notificações e Webhooks:** Configuração personalizada de limiares (sliders de porcentagem para RAM, CPU e Pool de conexões), intervalo anti-spam (cooldown), teste de conectividade de webhook e disparo automático de alertas críticos e de tráfego normalizado.

---

## 📁 Estrutura de Pastas

```text
HotWebinar/
├── backend/                  # API em Python com FastAPI
│   ├── app/
│   │   ├── api/v1/endpoints/ # Rotas (users, backups, logs, webinars)
│   │   ├── core/             # Configurações, segurança, database e logger
│   │   ├── models/           # Modelos SQLAlchemy
│   │   ├── schemas/          # Schemas Pydantic
│   │   ├── services/         # Regras de negócio (storage, backups, logs, sync)
│   │   └── main.py           # Entrypoint da aplicação
│   ├── tests/                # Testes unitários com pytest
│   ├── Dockerfile
│   └── requirements.txt
│
├── frontend/                 # Interface React + Vite
│   ├── src/
│   │   ├── components/       # Componentes reutilizáveis
│   │   │   ├── automated-backup/ # Modais e abas de backup
│   │   │   ├── infrastructure/   # Painel de Infraestrutura e Recursos
│   │   │   ├── user-management/  # Gestão de usuários e modal de criação manual
│   │   │   ├── LogManagement.jsx # Terminal de logs dos contêineres
│   │   │   └── Sidebar.jsx       # Menu de navegação lateral (280px, sem quebra de texto)
│   │   ├── styles/           # Folhas de estilo modulares (< 500 linhas)
│   │   ├── context/          # ToastContext e autenticação
│   │   ├── services/         # authInterceptor e utilitários
│   │   └── App.jsx
│   ├── Dockerfile
│   ├── nginx.conf
│   └── package.json
│
└── docker/                   # Orquestração de contêineres
    └── docker-compose-local.yml
```

---

## 🚀 Como Executar com Docker

Para subir todo o ecossistema (PostgreSQL, Backend FastAPI e Frontend Nginx):

```bash
docker compose -f docker/docker-compose-local.yml up -d --build
```

- **Frontend**: `http://localhost:7080`
- **Backend API**: `http://localhost:9080`
- **Documentação Swagger**: `http://localhost:9080/docs`
- **PostgreSQL**: `localhost:6432`

---

## 🧪 Como Rodar os Testes Unitários

### Frontend (Vitest + React Testing Library)
```bash
cd frontend
npm test -- --run
```

### Backend (Pytest)
```bash
docker compose -f docker/docker-compose-local.yml exec backend pytest
# ou localmente:
cd backend
pytest
```
