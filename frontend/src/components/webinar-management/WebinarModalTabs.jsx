import React, { useState, useEffect, useRef } from 'react';
import { Settings, FileText, MessageSquare, ShoppingBag, Users, Video, BarChart3, ChevronDown, Sparkles, Webhook, Activity } from 'lucide-react';

export default function WebinarModalTabs({
  activeTab,
  setActiveTab,
  isMeeting,
  isEditing,
  scriptedMessagesCount = 0,
}) {
  const [moreOpen, setMoreOpen] = useState(false);
  const dropdownRef = useRef(null);

  const primaryTabs = isMeeting
    ? [
        { key: 'general', label: 'Dados Gerais', icon: Settings, testId: 'tab-general-settings' },
        { key: 'landing', label: 'Página de Inscrição', icon: FileText, testId: 'tab-landing-settings' },
        { key: 'attendees', label: 'Inscritos / Leads', icon: Users, testId: 'tab-attendees-settings' },
        { key: 'recordings', label: 'Gravações', icon: Video, testId: 'tab-recordings-settings' },
      ]
    : [
        { key: 'general', label: 'Dados Gerais', icon: Settings, testId: 'tab-general-settings' },
        { key: 'landing', label: 'Página de Inscrição', icon: FileText, testId: 'tab-landing-settings' },
        { key: 'chat', label: `Roteiro do Chat (${scriptedMessagesCount})`, icon: MessageSquare, testId: 'tab-chat-settings' },
      ];

  const extraTabs = isMeeting
    ? [
        { key: 'engagement_replay', label: 'Engajamento & Replay', icon: Sparkles, testId: 'tab-engagement-replay-settings' },
        { key: 'webhooks', label: 'Webhooks', icon: Webhook, testId: 'tab-webhooks-settings' },
        { key: 'pixels', label: 'Pixels & Rastreamento', icon: Activity, testId: 'tab-pixels-settings' },
        { key: 'chat_history', label: 'Histórico do Chat', icon: MessageSquare, testId: 'tab-chat-history-settings' },
      ]
    : [
        { key: 'offer', label: 'Oferta & Pitch', icon: ShoppingBag, testId: 'tab-offer-settings' },
        { key: 'attendees', label: 'Inscritos / Leads', icon: Users, testId: 'tab-attendees-settings' },
        { key: 'engagement_replay', label: 'Engajamento & Replay', icon: Sparkles, testId: 'tab-engagement-replay-settings' },
        { key: 'webhooks', label: 'Webhooks', icon: Webhook, testId: 'tab-webhooks-settings' },
        { key: 'pixels', label: 'Pixels & Rastreamento', icon: Activity, testId: 'tab-pixels-settings' },
        ...(isEditing
          ? [
              { key: 'chat_history', label: 'Mensagens Reais', icon: MessageSquare, testId: 'tab-chat-history-settings' },
              { key: 'retention', label: 'Retenção & Funil', icon: BarChart3, testId: 'tab-retention-settings' },
            ]
          : []),
      ];

  const activeExtraTab = extraTabs.find((tab) => tab.key === activeTab);

  useEffect(() => {
    if (!moreOpen) return undefined;
    const handleClickOutside = (e) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target)) {
        setMoreOpen(false);
      }
    };
    const handleEsc = (e) => {
      if (e.key === 'Escape') setMoreOpen(false);
    };
    document.addEventListener('mousedown', handleClickOutside);
    window.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      window.removeEventListener('keydown', handleEsc);
    };
  }, [moreOpen]);

  return (
    <div className="editor-subtabs-nav">
      {primaryTabs.map((tab) => {
        const Icon = tab.icon;
        return (
          <button
            key={tab.key}
            type="button"
            className={`editor-subtab-btn ${activeTab === tab.key ? 'active' : ''}`}
            onClick={() => {
              setActiveTab(tab.key);
              setMoreOpen(false);
            }}
            data-testid={tab.testId}
          >
            <Icon size={15} />
            <span>{tab.label}</span>
          </button>
        );
      })}

      {extraTabs.length > 0 && (
        <div className="editor-more-tabs-wrapper" ref={dropdownRef}>
          <button
            type="button"
            className={`editor-subtab-btn ${activeExtraTab ? 'active' : ''}`}
            onClick={() => setMoreOpen((prev) => !prev)}
            data-testid="btn-more-tabs"
            aria-expanded={moreOpen}
          >
            <span>{activeExtraTab ? `Mais · ${activeExtraTab.label}` : 'Mais configurações'}</span>
            <ChevronDown size={15} />
          </button>

          {moreOpen && (
            <div className="editor-more-tabs-dropdown" data-testid="more-tabs-dropdown" role="menu">
              {extraTabs.map((tab) => {
                const Icon = tab.icon;
                return (
                  <button
                    key={tab.key}
                    type="button"
                    role="menuitem"
                    className={`editor-more-tab-item ${activeTab === tab.key ? 'active' : ''}`}
                    onClick={() => {
                      setActiveTab(tab.key);
                      setMoreOpen(false);
                    }}
                    data-testid={tab.testId}
                  >
                    <Icon size={15} />
                    <span>{tab.label}</span>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
