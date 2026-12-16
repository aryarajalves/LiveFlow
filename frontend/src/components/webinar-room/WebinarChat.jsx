import React, { useState, useEffect, useRef } from 'react';
import { Send, MessageSquare, ArrowDown, ShieldCheck, PanelRightClose, Lock, CornerDownRight } from 'lucide-react';
import ChatThreadModal, { CompactReactionsBar } from './ChatThreadModal';
import ChatStickyAnnouncementBanner from './ChatStickyAnnouncementBanner';
import ChatDeleteConfirmModal from './ChatDeleteConfirmModal';
import { ChatMessageInlineEditor, ChatMessageEditDeleteButtons } from './ChatMessageEditControls';

const EMPTY_LIST = [];

const formatBrasiliaFullDateTime = (ts) => {
  try {
    const d = ts ? new Date(ts) : new Date();
    return d.toLocaleString('pt-BR', {
      timeZone: 'America/Sao_Paulo',
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }).replace(',', ' às');
  } catch {
    return '';
  }
};

const formatBrasiliaShortTime = (ts) => {
  try {
    const d = ts ? new Date(ts) : new Date();
    return d.toLocaleTimeString('pt-BR', {
      timeZone: 'America/Sao_Paulo',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return '';
  }
};

const formatBrasiliaDateKey = (ts) => {
  try {
    const d = ts ? new Date(ts) : new Date();
    return d.toLocaleDateString('pt-BR', {
      timeZone: 'America/Sao_Paulo',
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
    });
  } catch {
    return '';
  }
};

const formatBrasiliaShortDateTime = (ts) => {
  try {
    const d = ts ? new Date(ts) : new Date();
    const datePart = d.toLocaleDateString('pt-BR', {
      timeZone: 'America/Sao_Paulo',
      day: '2-digit',
      month: '2-digit',
    });
    const timePart = formatBrasiliaShortTime(d);
    return timePart ? `${datePart} · ${timePart}` : datePart;
  } catch {
    return '';
  }
};

const formatBrasiliaDateBadge = (ts) => {
  const dateKey = formatBrasiliaDateKey(ts);
  if (!dateKey) return '';
  const now = Date.now();
  const todayKey = formatBrasiliaDateKey(now);
  const yesterdayKey = formatBrasiliaDateKey(now - 86400000);
  if (dateKey === todayKey) return `Hoje · ${dateKey}`;
  if (dateKey === yesterdayKey) return `Ontem · ${dateKey}`;
  return dateKey;
};

export default function WebinarChat({
  currentTime = 0,
  scriptedMessages = EMPTY_LIST,
  liveModeratorMessages = EMPTY_LIST,
  userName = 'Participante',
  chatTitle = 'Chat da Transmissão',
  isLiveMeeting = false,
  externalMessages = EMPTY_LIST,
  onSendExternalMessage,
  canAccessAdminChat = false,
  adminMessages = EMPTY_LIST,
  onSendAdminMessage,
  onReactMessage,
  onEditMessage,
  onDeleteMessage,
  onToggleCollapse,
  onRecordedUserMessage,
  stickyAnnouncement = null,
}) {
  const [messages, setMessages] = useState([]);
  const [inputMessage, setInputMessage] = useState('');
  const [userScrolledUp, setUserScrolledUp] = useState(false);
  const [activeChatTab, setActiveChatTab] = useState('public'); // 'public' | 'admin'
  const [activeThreadParentId, setActiveThreadParentId] = useState(null);
  const [localReactions, setLocalReactions] = useState({});
  const [editingMsgId, setEditingMsgId] = useState(null);
  const [deletingMsg, setDeletingMsg] = useState(null);
  const chatListRef = useRef(null);

  useEffect(() => {
    if (!canAccessAdminChat && activeChatTab === 'admin') {
      setActiveChatTab('public');
      setActiveThreadParentId(null);
    }
  }, [canAccessAdminChat, activeChatTab]);

  const mapLiveMsg = (m, isAdminChannel = false) => ({
    id: m.id,
    parentId: m.parentId || null,
    reactions: m.reactions,
    author: m.authorName || (isAdminChannel ? 'Admin' : 'Participante'),
    authorPhone: m.authorPhone || '',
    text: m.text,
    edited: Boolean(m.edited),
    isUser: m.isMe,
    ...(isAdminChannel ? { isModerator: true } : {}),
    shortTime: formatBrasiliaShortTime(m.timestamp),
    shortDateTime: formatBrasiliaShortDateTime(m.timestamp),
    dateKey: formatBrasiliaDateKey(m.timestamp),
    dateBadge: formatBrasiliaDateBadge(m.timestamp),
    fullDateTime: formatBrasiliaFullDateTime(m.timestamp),
  });

  const liveFormattedMessages = (externalMessages || []).map((m) => mapLiveMsg(m, false));
  const adminFormattedMessages = (adminMessages || []).map((m) => mapLiveMsg(m, true));

  const isAdminTab = isLiveMeeting && canAccessAdminChat && activeChatTab === 'admin';
  const activeMessages = isLiveMeeting
    ? (isAdminTab ? adminFormattedMessages : liveFormattedMessages)
    : messages;

  const rootMessages = activeMessages.filter((m) => !m.parentId);
  const getRepliesFor = (parentId) => activeMessages.filter((m) => m.parentId === parentId);
  const activeThreadParent = activeThreadParentId
    ? rootMessages.find((m) => m.id === activeThreadParentId) || null
    : null;

  const handleToggleReaction = (msg, emoji) => {
    if (onReactMessage) {
      onReactMessage(msg.id, emoji, isAdminTab);
    }
    if (msg.reactions === undefined) {
      setLocalReactions((prev) => {
        const msgReacts = prev[msg.id] || {};
        const users = msgReacts[emoji] || [];
        const nextUsers = users.includes('local') ? users.filter((u) => u !== 'local') : [...users, 'local'];
        return { ...prev, [msg.id]: { ...msgReacts, [emoji]: nextUsers } };
      });
    }
  };

  const getReactionCount = (msg, emoji) => {
    const source = msg.reactions !== undefined ? msg.reactions : (localReactions[msg.id] || {});
    return source && source[emoji] ? source[emoji].length : 0;
  };

  // Monitora a linha do tempo do vídeo e libera mensagens do roteiro no momento exato
  useEffect(() => {
    if (isLiveMeeting) return;
    const pastScripted = scriptedMessages.filter((msg) => msg.offset <= currentTime);

    setMessages((prev) => {
      const modMapped = (liveModeratorMessages || []).map((m) => {
        const existing = prev.find((p) => p.id === `live-mod-${m.id}`);
        return existing || {
          id: `live-mod-${m.id}`,
          parentId: null,
          offset: currentTime,
          author: m.authorName || 'Equipe de Suporte',
          text: m.text,
          isModerator: true,
        };
      });
      if (prev.length === 0 && pastScripted.length === 0 && modMapped.length === 0) return prev;
      const scriptIds = new Set(pastScripted.map((m) => m.id));
      const modIds = new Set(modMapped.map((m) => m.id));
      const filteredPrev = prev.filter((m) => !scriptIds.has(m.id) && !modIds.has(m.id) && m.isUser);
      return [...pastScripted, ...filteredPrev, ...modMapped].sort((a, b) => a.offset - b.offset);
    });
  }, [currentTime, scriptedMessages, liveModeratorMessages, isLiveMeeting]);

  useEffect(() => {
    if (!userScrolledUp && chatListRef.current) {
      chatListRef.current.scrollTop = chatListRef.current.scrollHeight;
    }
  }, [activeMessages, userScrolledUp]);

  const handleScroll = () => {
    if (!chatListRef.current) return;
    const { scrollTop, scrollHeight, clientHeight } = chatListRef.current;
    const isAtBottom = scrollHeight - scrollTop - clientHeight < 60;
    setUserScrolledUp(!isAtBottom);
  };

  const scrollToBottom = () => {
    if (chatListRef.current) {
      chatListRef.current.scrollTo({ top: chatListRef.current.scrollHeight, behavior: 'smooth' });
      setUserScrolledUp(false);
    }
  };

  const sendMessageWithParent = (text, parentId = null) => {
    if (!text || !text.trim()) return;
    if (isAdminTab && onSendAdminMessage) {
      onSendAdminMessage(text.trim(), parentId);
      return;
    }
    if (isLiveMeeting && onSendExternalMessage) {
      onSendExternalMessage(text.trim(), parentId);
      return;
    }
    const now = Date.now();
    if (onRecordedUserMessage) {
      onRecordedUserMessage(text.trim(), currentTime);
    }
    setMessages((prev) => [
      ...prev,
      {
        id: `user-${now}`,
        parentId,
        offset: currentTime,
        author: userName,
        text: text.trim(),
        isUser: true,
        ...(isLiveMeeting
          ? {
              shortTime: formatBrasiliaShortTime(now),
              shortDateTime: formatBrasiliaShortDateTime(now),
              dateKey: formatBrasiliaDateKey(now),
              dateBadge: formatBrasiliaDateBadge(now),
              fullDateTime: formatBrasiliaFullDateTime(now),
            }
          : {}),
      },
    ]);
  };

  const handleSendMessage = (e) => {
    e.preventDefault();
    if (!inputMessage.trim()) return;
    sendMessageWithParent(inputMessage.trim(), null);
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

      {isLiveMeeting && canAccessAdminChat && (
        <div className="chat-channel-tabs" data-testid="chat-channel-tabs">
          <button
            type="button"
            className={`chat-channel-tab ${activeChatTab === 'public' ? 'active' : ''}`}
            onClick={() => { setActiveChatTab('public'); setActiveThreadParentId(null); }}
            data-testid="tab-chat-public"
          >
            Chat Geral
          </button>
          <button
            type="button"
            className={`chat-channel-tab admin-tab ${activeChatTab === 'admin' ? 'active' : ''}`}
            onClick={() => { setActiveChatTab('admin'); setActiveThreadParentId(null); }}
            data-testid="tab-chat-admin"
          >
            <Lock size={12} />
            <span>Chat Admins</span>
          </button>
        </div>
      )}

      {!isAdminTab && (
        <ChatStickyAnnouncementBanner announcement={stickyAnnouncement} currentTime={currentTime} />
      )}

      <div
        ref={chatListRef}
        className="chat-messages-list"
        onScroll={handleScroll}
        data-testid="chat-messages-list"
      >
        {rootMessages.length === 0 ? (
          <div className="chat-empty-state">
            <p>
              {isAdminTab
                ? 'Chat exclusivo para Dono da Sala e Admins. As mensagens aqui não são visíveis para convidados.'
                : isLiveMeeting || scriptedMessages.length === 0
                ? 'O chat da reunião está aberto! Envie mensagens para os participantes.'
                : 'O chat está aberto! Deixe seu comentário ou tire suas dúvidas com o apresentador.'}
            </p>
          </div>
        ) : (
          rootMessages.map((msg, idx) => {
            const replies = getRepliesFor(msg.id);
            const prevDateKey = idx > 0 ? rootMessages[idx - 1].dateKey : '';
            const showDateDivider = Boolean(isLiveMeeting && msg.dateKey && msg.dateKey !== prevDateKey);
            return (
              <React.Fragment key={msg.id}>
                {showDateDivider && (
                  <div className="chat-date-divider" data-testid={`chat-date-divider-${msg.dateKey}`}>
                    <span>{msg.dateBadge}</span>
                  </div>
                )}
              <div
                className={`chat-message-item ${isLiveMeeting && msg.isUser ? 'chat-message-user' : ''} ${
                  msg.isModerator ? 'chat-message-moderator' : ''
                }`}
                data-testid={`chat-message-${msg.id}`}
              >
                {/* Linha 1: Nome + Badges + Data e Horário (Data completa no hover/title) */}
                <div className="chat-author-line">
                  <span className="chat-author-name">{msg.author}</span>
                  {msg.isModerator && (
                    <span className="moderator-badge">
                      <ShieldCheck size={12} /> Moderador
                    </span>
                  )}
                  {isLiveMeeting && msg.isUser && <span className="user-self-badge">Você</span>}
                  {isLiveMeeting && (msg.shortDateTime || msg.shortTime) && (
                    <span
                      className="chat-message-time"
                      title={msg.fullDateTime}
                      data-testid={`chat-time-${msg.id}`}
                    >
                      {msg.shortDateTime || msg.shortTime}
                    </span>
                  )}
                </div>

                {/* Linha 2 discreta: WhatsApp em linha própria apenas para outros participantes (não polui "Você") */}
                {canAccessAdminChat && !msg.isUser && msg.authorPhone && (
                  <div className="chat-author-phone-line">
                    <span className="chat-author-phone" data-testid={`chat-author-phone-${msg.id}`}>
                      📱 {String(msg.authorPhone).replace(/\s+/g, '')}
                    </span>
                  </div>
                )}

                {editingMsgId === msg.id ? (
                  <ChatMessageInlineEditor
                    initialText={msg.text}
                    onCancel={() => setEditingMsgId(null)}
                    onSave={(nextText) => {
                      if (onEditMessage) onEditMessage(msg.id, nextText, isAdminTab);
                      else setMessages((prev) => prev.map((m) => (m.id === msg.id ? { ...m, text: nextText, edited: true } : m)));
                      setEditingMsgId(null);
                    }}
                  />
                ) : (
                  <p className="chat-message-text">
                    {msg.text}
                    {msg.edited && <span style={{ fontSize: '10.5px', color: '#94a3b8', marginLeft: '6px' }}>(editado)</span>}
                  </p>
                )}

                {/* Barra Compacta: Reações + Editar/Excluir + Responder */}
                <div className="chat-message-actions">
                  <CompactReactionsBar
                    msg={msg}
                    getReactionCount={getReactionCount}
                    onToggleReaction={handleToggleReaction}
                  />
                  {isLiveMeeting && (
                    <ChatMessageEditDeleteButtons
                      msg={msg}
                      canEdit={Boolean(msg.isUser)}
                      canDelete={Boolean(msg.isUser || canAccessAdminChat)}
                      onStartEdit={(m) => setEditingMsgId(m.id)}
                      onRequestDelete={(m) => setDeletingMsg(m)}
                    />
                  )}
                  <button
                    type="button"
                    className="chat-reply-trigger-btn"
                    onClick={() => setActiveThreadParentId(msg.id)}
                    data-testid={`btn-reply-${msg.id}`}
                    title="Responder na thread"
                  >
                    <CornerDownRight size={12} />
                    <span>Responder</span>
                  </button>
                </div>

                {/* Texto indicando quantidade de respostas que abre o Popup da Thread */}
                {replies.length > 0 && (
                  <button
                    type="button"
                    className="chat-thread-count-link"
                    onClick={() => setActiveThreadParentId(msg.id)}
                    data-testid={`btn-open-thread-${msg.id}`}
                  >
                    <CornerDownRight size={12} />
                    <span>
                      {replies.length} {replies.length === 1 ? 'resposta' : 'respostas'}
                    </span>
                  </button>
                )}
              </div>
              </React.Fragment>
            );
          })
        )}
      </div>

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

      {/* Popup de Confirmação para Exclusão de Comentário */}
      <ChatDeleteConfirmModal
        message={deletingMsg}
        onCancel={() => setDeletingMsg(null)}
        onConfirm={(target) => {
          if (onDeleteMessage) onDeleteMessage(target.id, isAdminTab);
          else setMessages((prev) => prev.filter((m) => m.id !== target.id && m.parentId !== target.id));
          if (activeThreadParentId === target.id) setActiveThreadParentId(null);
          setDeletingMsg(null);
        }}
      />

      {/* Popup Centralizado da Thread de Respostas */}
      {activeThreadParent && (
        <ChatThreadModal
          parentMessage={activeThreadParent}
          replies={getRepliesFor(activeThreadParent.id)}
          canAccessAdminChat={canAccessAdminChat}
          getReactionCount={getReactionCount}
          onToggleReaction={handleToggleReaction}
          onSendReply={(text, parentId) => sendMessageWithParent(text, parentId)}
          onClose={() => setActiveThreadParentId(null)}
        />
      )}
    </div>
  );
}
