import React, { useState, useEffect, useRef } from 'react';
import { Send, MessageSquare, ArrowDown, ShieldCheck, PanelRightClose } from 'lucide-react';

export default function WebinarChat({
  currentTime = 0,
  scriptedMessages = [],
  userName = 'Participante',
  chatTitle = 'Chat da Transmissão',
  isLiveMeeting = false,
  externalMessages = [],
  onSendExternalMessage,
  onToggleCollapse,
}) {
  const [messages, setMessages] = useState([]);
  const [inputMessage, setInputMessage] = useState('');
  const [userScrolledUp, setUserScrolledUp] = useState(false);
  const chatListRef = useRef(null);

  const liveFormattedMessages = (externalMessages || []).map((m) => ({
    id: m.id,
    author: m.authorName || 'Participante',
    text: m.text,
    isUser: m.isMe,
    createdAt: new Date(m.timestamp).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }),
  }));

  const activeMessages = isLiveMeeting ? liveFormattedMessages : messages;

  // Monitora a linha do tempo do vídeo e libera mensagens do roteiro no momento exato
  useEffect(() => {
    // Encontra mensagens do roteiro que já deveriam ter aparecido até o currentTime
    const pastScripted = scriptedMessages.filter((msg) => msg.offset <= currentTime);

    setMessages((prev) => {
      // Mensagens enviadas pelo próprio usuário devem ser mantidas
      const userSent = prev.filter((m) => m.isUser);
      // Evita duplicatas de mensagens do roteiro por ID
      const scriptIds = new Set(pastScripted.map((m) => m.id));
      const filteredPrev = prev.filter((m) => !scriptIds.has(m.id) && m.isUser);
      
      const combined = [...pastScripted, ...filteredPrev].sort((a, b) => a.offset - b.offset);
      return combined;
    });
  }, [currentTime, scriptedMessages]);

  // Auto-scroll para a última mensagem caso o usuário não tenha rolado para cima
  useEffect(() => {
    if (!userScrolledUp && chatListRef.current) {
      chatListRef.current.scrollTop = chatListRef.current.scrollHeight;
    }
  }, [activeMessages, userScrolledUp]);

  // Detecta rolagem manual do usuário
  const handleScroll = () => {
    if (!chatListRef.current) return;
    const { scrollTop, scrollHeight, clientHeight } = chatListRef.current;
    const isAtBottom = scrollHeight - scrollTop - clientHeight < 60;
    setUserScrolledUp(!isAtBottom);
  };

  const scrollToBottom = () => {
    if (chatListRef.current) {
      chatListRef.current.scrollTo({
        top: chatListRef.current.scrollHeight,
        behavior: 'smooth',
      });
      setUserScrolledUp(false);
    }
  };

  const handleSendMessage = (e) => {
    e.preventDefault();
    if (!inputMessage.trim()) return;

    if (onSendExternalMessage) {
      onSendExternalMessage(inputMessage.trim());
      setInputMessage('');
      setUserScrolledUp(false);
      return;
    }

    const newMessage = {
      id: `user-${Date.now()}`,
      offset: currentTime,
      author: userName,
      text: inputMessage.trim(),
      isUser: true,
      createdAt: new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }),
    };

    setMessages((prev) => [...prev, newMessage]);
    setInputMessage('');
    setUserScrolledUp(false);
  };

  return (
    <div className="webinar-chat-container" data-testid="webinar-chat">
      <div className="chat-header">
        <div className="chat-header-title">
          <MessageSquare size={16} />
          <span>{chatTitle}</span>
        </div>
        <div className="chat-header-actions">
          <span className="chat-online-pill">Ao vivo</span>
          {onToggleCollapse && (
            <button
              type="button"
              className="chat-collapse-btn"
              onClick={onToggleCollapse}
              title="Recolher chat"
              data-testid="btn-collapse-chat"
            >
              <PanelRightClose size={16} />
            </button>
          )}
        </div>
      </div>

      <div
        ref={chatListRef}
        className="chat-messages-list"
        onScroll={handleScroll}
        data-testid="chat-messages-list"
      >
        {activeMessages.length === 0 ? (
          <div className="chat-empty-state">
            <p>
              {isLiveMeeting || scriptedMessages.length === 0
                ? 'O chat da reunião está aberto! Envie mensagens para os participantes.'
                : 'O chat está aberto! Deixe seu comentário ou tire suas dúvidas com o apresentador.'}
            </p>
          </div>
        ) : (
          activeMessages.map((msg) => (
            <div
              key={msg.id}
              className={`chat-message-item ${msg.isUser ? 'chat-message-user' : ''} ${
                msg.isModerator ? 'chat-message-moderator' : ''
              }`}
              data-testid={`chat-message-${msg.id}`}
            >
              <div className="chat-author-line">
                <span className="chat-author-name">{msg.author}</span>
                {msg.isModerator && (
                  <span className="moderator-badge">
                    <ShieldCheck size={12} /> Moderador
                  </span>
                )}
                {msg.isUser && <span className="user-self-badge">Você</span>}
              </div>
              <p className="chat-message-text">{msg.text}</p>
            </div>
          ))
        )}
      </div>

      {/* Botão flutuante para descer o chat quando novas mensagens chegam */}
      {userScrolledUp && (
        <button
          type="button"
          className="chat-scroll-bottom-btn"
          onClick={scrollToBottom}
          data-testid="scroll-to-bottom-button"
        >
          <ArrowDown size={14} />
          <span>Novas mensagens</span>
        </button>
      )}

      {/* Caixa de Entrada de Mensagens */}
      <form onSubmit={handleSendMessage} className="chat-input-form" data-testid="chat-input-form">
        <input
          type="text"
          className="chat-text-input"
          placeholder="Envie uma mensagem..."
          value={inputMessage}
          onChange={(e) => setInputMessage(e.target.value)}
          maxLength={280}
          data-testid="chat-input-field"
        />
        <button
          type="submit"
          className="chat-send-btn"
          disabled={!inputMessage.trim()}
          title="Enviar"
          data-testid="chat-send-button"
        >
          <Send size={16} />
        </button>
      </form>
    </div>
  );
}
