# Novas Features (Inspiradas no WebinarJam / EverWebinar)

Lista de funcionalidades planejadas para futuras evoluções do **HotWebinar / LiveFlow**.

---

## 1. Conversão & Vendas
- [x] **Cronômetro regressivo na oferta (Countdown Timer):** relógio em contagem regressiva dentro do card da oferta (ex.: *"Bônus especial expira em 14:59"*) para gerar urgência real durante o pitch.
- [ ] **Escassez dinâmica ("Restam X vagas"):** contador de vagas/unidades restantes que diminui ao longo do pitch (manualmente no ao vivo ou programado por minuto no modo gravado).
- [ ] **Anúncio fixado no topo do chat (Sticky Announcement):** mensagem destacada e fixada no topo do chat (ex.: link de checkout, aviso de bônus ou instrução) que aparece em um minuto específico e permanece visível mesmo com a rolagem do chat.
- [ ] **Redirecionamento automático pós-live (Post-Webinar Redirect):** ao encerrar a transmissão, redireciona o espectador automaticamente para uma URL configurada (página de checkout, página de bônus ou WhatsApp).

---

## 2. Engajamento na Sala
- [x] **Enquetes e pesquisas ao vivo (Polls & Surveys):** perguntas de múltipla escolha exibidas na tela em um minuto específico (gravado) ou disparadas em tempo real (ao vivo), com exibição de resultados e registro das respostas por lead.
- [x] **Materiais para download na sala (Handouts):** envio de PDFs, checklists, planilhas ou slides liberados em um minuto específico ou sob demanda para o participante baixar direto da sala sem sair da transmissão.
- [ ] **Destaque de participantes (Attendee Spotlight):** no modo ao vivo (LiveFlow Meet), botão de 1 clique para o apresentador puxar um participante da plateia para o palco (câmera/microfone) para tira-dúvidas ou depoimento, e devolvê-lo à plateia em seguida.
- [ ] **Injeção de vídeos gravados na live ao vivo (Video Injection):** permite ao apresentador rodar um vídeo pré-gravado (depoimento, vinheta, demonstração) direto no player principal da live ao vivo, sincronizado para todos os espectadores.
- [x] **Reações flutuantes na tela:** corações, palmas ou fogo que sobem na lateral do player (tanto reais quanto programados no roteiro) para reforçar a energia e prova social da transmissão.

---

## 3. Realismo & Controle de Sala
- [ ] **Bloqueio de reentrada e controle por sessão:** impede que o mesmo participante assista em horários irreais ou burle sessões encerradas, permitindo configurar regras inteligentes de horários, bloqueio de dias específicos e controle de acesso por sessão.

---

## 4. Automação, Rastreamento & Recuperação
- [ ] **Tagueamento comportamental (Behavioral Tagging) + Webhooks de saída:** disparo automático de tags e webhooks (n8n, Make, Zapier, CRMs, WhatsApp/W-API) conforme o comportamento do lead (*inscreveu-se*, *faltou*, *saiu antes do pitch*, *viu o pitch e não clicou*, *clicou na oferta*).
- [ ] **Sequência automática de lembretes:** disparos programados de mensagens (E-mail / WhatsApp / SMS) antes da live (*24h antes, 1h antes, 15 min antes, "Estamos ao vivo"*) e após o evento (*replay para ausentes, fechamento de carrinho*).
- [ ] **Pixel e scripts de rastreamento por etapa:** campos dedicados para Meta Pixel, Google Tag Manager e TikTok Pixel com disparo de eventos distintos em *Inscrição*, *Entrou na Sala*, *Viu a Oferta* e *Clicou no Checkout*.
- [ ] **Webhook de entrada (Inscrição em 1 clique):** endpoint para cadastrar leads automaticamente a partir de páginas externas, formulários ou fluxos de WhatsApp/ManyChat, já retornando o link direto e único de acesso à sala.
