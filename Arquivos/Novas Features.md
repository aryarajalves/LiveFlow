# Novas Features (Inspiradas no WebinarJam / EverWebinar)

Lista de funcionalidades planejadas para futuras evoluções do **HotWebinar / LiveFlow**.

---

## 1. Conversão & Vendas
- [x] **Cronômetro regressivo na oferta (Countdown Timer):** relógio em contagem regressiva dentro do card da oferta (ex.: *"Bônus especial expira em 14:59"*) para gerar urgência real durante o pitch.
- [x] **Escassez dinâmica ("Restam X vagas"):** contador de vagas/unidades restantes que diminui ao longo do pitch (manualmente no ao vivo ou programado por minuto no modo gravado).
- [x] **Anúncio fixado no topo do chat (Sticky Announcement):** mensagem destacada e fixada no topo do chat (ex.: link de checkout, aviso de bônus ou instrução) que aparece em um minuto específico e permanece visível mesmo com a rolagem do chat.
- [x] **Redirecionamento automático pós-live (Post-Webinar Redirect):** ao encerrar a transmissão, redireciona o espectador automaticamente para uma URL configurada (página de checkout, página de bônus ou WhatsApp).

---

## 2. Engajamento na Sala
- [x] **Enquetes e pesquisas ao vivo (Polls & Surveys):** perguntas de múltipla escolha exibidas na tela em um minuto específico (gravado) ou disparadas em tempo real (ao vivo), com exibição de resultados e registro das respostas por lead.
- [x] **Materiais para download na sala (Handouts):** envio de PDFs, checklists, planilhas ou slides liberados em um minuto específico ou sob demanda para o participante baixar direto da sala sem sair da transmissão.
- [x] **Destaque de participantes (Attendee Spotlight):** no modo ao vivo (LiveFlow Meet), botão de 1 clique para o apresentador puxar um participante da plateia para o palco (câmera/microfone) para tira-dúvidas ou depoimento, e devolvê-lo à plateia em seguida.
- [x] **Injeção de vídeos gravados na live ao vivo (Video Injection):** permite ao apresentador rodar um vídeo pré-gravado (depoimento, vinheta, demonstração) direto no player principal da live ao vivo, sincronizado para todos os espectadores.
- [x] **Reações flutuantes na tela:** corações, palmas ou fogo que sobem na lateral do player (tanto reais quanto programados no roteiro) para reforçar a energia e prova social da transmissão.

---

## 3. Realismo & Controle de Sala
- [x] **Bloqueio de reentrada e controle por sessão:** impede que o mesmo participante assista em horários irreais ou burle sessões encerradas, permitindo configurar regras inteligentes de horários, bloqueio de dias específicos e controle de acesso por sessão.
- [ ] **Chat Interativo com IA via AgentFlow (Moderador/Suporte IA + Espectadores IA):** respostas automáticas e naturais no chat da live gravada quando um lead real interage ou faz perguntas (incluindo dúvidas de oferta/produto, comentários gerais ou perguntas como *"é ao vivo?"*), integrado ao **AgentFlow** (nossa plataforma própria de agentes). Inclui:
  - **Integração nativa com o AgentFlow:** o prompt, as bases de conhecimento (FAQ do produto, regras comerciais, materiais) e demais recursos do agente ficam configurados e gerenciados dentro do **AgentFlow**, recebendo do LiveFlow o contexto da live (transcrição/minuto atual do vídeo, histórico recente do chat e mensagem do lead);
  - Modos configuráveis por webinar (somente Moderador IA, somente Espectadores IA ou Híbrido), permitindo vincular o(s) agente(s) do AgentFlow ao webinar;
  - Delay humano aleatório (5s a 18s), respostas curtas/informais e filtro para ignorar mensagens triviais (*"top"*, *"👏"*);
  - Travas de segurança contra *Prompt Injection*, rate limit e cooldown por lead para proteção de custos e estabilidade;
  - Registro das respostas na aba **Mensagens Reais** com marcação discreta `[IA]` apenas para auditoria do admin.

---

## 4. Automação, Rastreamento & Recuperação
- [x] **Tagueamento comportamental (Behavioral Tagging) + Webhooks de saída:** disparo automático de webhooks (n8n, Make, Zapier, CRMs) por webinar conforme o comportamento do lead (*novo inscrito*, *viu a oferta*, *clicou na oferta*, *clicou no WhatsApp*, *chegou ao final do vídeo*, *enviou mensagem no chat*).
- [x] **Pixel e scripts de rastreamento por etapa:** campos dedicados para Meta Pixel, Google Tag Manager e TikTok Pixel com disparo de eventos distintos em *Inscrição*, *Entrou na Sala*, *Viu a Oferta*, *Clicou no Checkout* e *Clicou no WhatsApp*.
