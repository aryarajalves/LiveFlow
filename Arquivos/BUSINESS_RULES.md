# Regras de Negócio do Sistema (HotWebinar)

Este documento centraliza as decisões e regras de domínio da plataforma **HotWebinar**. Todas as implementações devem consultar e respeitar as definições aqui registradas.

---

## 🎥 1. Armazenamento e Hospedagem de Vídeos
* **Zero Consumo de HD no Servidor:**
  - Nenhum vídeo de webinar é armazenado no disco rígido local da VPS / contêiner Docker.
  - Todos os vídeos devem residir exclusivamente em **Object Storage Nuvem (Backblaze B2 / AWS S3)** ou links diretos de CDN (Bunny.net, Cloudflare Stream, Vimeo/HLS).
  - O backend fornece endpoints para gerar URLs pré-assinadas (*Pre-signed URLs*) para upload direto para o bucket do Backblaze B2, evitando tráfego e gravação de arquivos grandes no servidor local.

---

## ⏱️ 2. Motor de Sincronização Temporal (Master Clock)
* **Sincronia Estrita via Servidor:**
  - O cálculo de em qual segundo o vídeo e o chat estão nunca é delegado ao cliente (navegador).
  - A API calcula: `currentTime = (horário_atual - horário_início_sessão)`.
  - Se `currentTime > duration_seconds`, a transmissão é considerada concluída.
* **Modelos de Agendamento:**
  - **Just-In-Time:** Sessões cíclicas (ex: a cada 15 minutos). O backend arredonda para o ciclo mais recente. Se o ciclo foi às 14:00 e o lead entra às 14:06:30, ele entra no segundo `390`.
  - **Instantâneo:** Começa no momento do clique do participante.
  - **Recorrente:** Horários fixos programados pelo produtor (ex: toda terça e quinta às 20h).

---

## 💬 3. Chat Dinâmico e Interativo
* **Roteiro Programado:** Mensagens pré-configuradas aparecem quando `offset <= currentTime`.
* **Mensagens do Usuário Real:** Usuários reais podem interagir; suas mensagens são exibidas instantaneamente para si e salvas no histórico.
* **Moderação:** Mensagens marcadas como `is_moderator: true` recebem selo visual de equipe/suporte.

---

## 💰 4. Ofertas e Escassez Temporizada (Pitch Engine)
* **Momento do Disparo:** O banner da oferta é acionado no segundo exato `trigger_time` definido no vídeo.
* **Escassez:** Cronômetro regressivo e decremento gradual simulado de vagas disponíveis para gerar urgência de compra.

---

## 📞 5. Tipos de Eventos / Transmissões (Live Gravada vs Reunião ao Vivo LiveFlow Meet)
* **Live Gravada / Automatizada (Evergreen / Just-in-Time):**
  - Utiliza vídeo hospedado na nuvem (Backblaze B2 ou link direto), chat programado sincronizado com Master Clock e oferta automática no pitch.
* **Reunião ao Vivo (LiveFlow Meet / Videoconferência Própria):**
  - O sistema gera automaticamente uma sala de videoconferência ao vivo própria e embutida na plataforma LiveFlow.
  - O produtor NÃO precisa criar nem colar links externos; a sala é gerenciada nativamente.
  - O participante acessa a Landing Page de inscrição, cadastra Nome, WhatsApp e E-mail (salvos na tabela `webinar_attendees` e visíveis na aba 'Inscritos / Leads').
  - Imediatamente após a inscrição, o participante entra na sala de conferência ao vivo com suporte a câmera, microfone, compartilhamento de tela e chat, mantendo 100% da experiência dentro do LiveFlow.
  - **Sem Oferta Automática:** Reuniões não exibem card ou popup de oferta temporizada na tela.
  - **Sem Contador Fake:** Reuniões não exibem o contador de espectadores simulados ("410 assistindo"), mantendo a interface limpa e autêntica de videoconferência.
  - **Chat Limpo e Sem Comentários Fakes:** O chat é 100% real para os participantes da reunião, sem mensagens programadas ou roteirizadas simuladas.
  - **Entrada Direta e Limpa:** Como os dados e dispositivos já são configurados na página inicial, o participante entra direto na chamada sem telas duplicadas.
  - **Compartilhamento de Tela e Gravação:** Suporte nativo a compartilhamento de tela (`display-capture`) e gravação da reunião com download local do arquivo.
  - **Painel / Modal de Configuração:** Ao selecionar "Reunião ao Vivo (LiveFlow Meet)", o modal desativa e oculta automaticamente as abas "Roteiro do Chat" e "Oferta & Pitch", mantendo o foco em Dados Gerais, Página de Inscrição e Inscritos / Leads.
  - **Multi-participantes:** Múltiplas pessoas podem entrar e interagir simultaneamente na mesma chamada através do link do evento.
  - O badge do evento na listagem indica "LiveFlow Meet" e o botão de ação principal é "Entrar na Reunião".
  - **Sistema de Levantar as Mãos (Raise Hand):** Participantes podem acionar o botão de levantar a mão para solicitar a fala. Um indicador visual (badge ✋) é exibido no card do participante e na lista da reunião. O participante ou os moderadores podem abaixar a mão a qualquer momento.
  - **Administradores da Live (Adms / Co-hosts):** O 1º usuário a entrar na sala vazia torna-se o Super Admin (Host). Somente o Super Admin pode promover ou remover qualquer participante como Admin da Live (clicando no participante ou no botão Tornar Admin).
  - **Visibilidade da Lista de Participantes, Chat de Admins e WhatsApp:** Apenas o Super Admin e os Admins da Live podem abrir/visualizar a lista de participantes (com paginação), acessar a aba exclusiva `Chat Admins` e visualizar o número de WhatsApp cadastrado pelos participantes tanto no chat quanto na lista de participantes.
  - **Moderação de Microfones:** O Superadmin e os Admins da live têm permissão para silenciar (mutar) ou solicitar ativação (desmutar) do microfone de qualquer usuário participante.
  - **Supressor de Ruído (Noise Suppression):** O motor de áudio WebRTC inclui filtros nativos de cancelamento de eco, ganho automático e supressão avançada de ruídos de fundo (com toggle no dock de controles).
  - **Persistência e Histórico do Chat do Meet:**
    - Todas as mensagens enviadas no `Chat Geral` e no `Chat Admins` (incluindo respostas em thread, reações com emoji, número de WhatsApp e horário de Brasília) são persistidas no banco de dados (`meet_chat_messages`).
    - Ao entrar em uma reunião em andamento ou atualizar a página (`F5`), o histórico é carregado automaticamente no chat ao vivo (mantendo o `Chat Admins` restrito apenas a Admins e Super Admin).
    - Nas configurações do evento (aba **Histórico do Chat**), o produtor pode visualizar ambos os canais em abas separadas, filtrar por data, exportar o conteúdo (`.txt` ou `.csv`) ou limpar o histórico mediante confirmação.

---

## 🔐 6. Sessão Única por Conta (Single Active Session)
* **Apenas 1 usuário conectado por conta:**
  - Não é permitido o uso simultâneo da mesma conta de usuário em diferentes dispositivos, navegadores ou sessões concorrentes.
  - Ao realizar um novo login em qualquer dispositivo, um novo identificador único de sessão (`active_session_id`) é gerado no banco e embutido no token JWT.
  - Qualquer sessão anterior que utilize um token com `active_session_id` divergente é imediatamente invalidada no backend com HTTP 401: *"Sua conta foi conectada em outro dispositivo. Você foi desconectado por segurança."*.
  - O frontend intercepta esse erro e desloga a sessão antiga automaticamente, redirecionando para o login com feedback visual.

---

## 🚪 7. Encerramento da Chamada (Sair da Reunião)
* Ao clicar no botão 'Sair' da videoconferência ao vivo, o sistema encerra as trilhas de mídia e fecha a aba do navegador (`window.close()`).
* Caso as políticas do navegador restrinjam o fechamento automático por script, uma tela limpa de conclusão é exibida com confirmação e botão para fechar a aba.
