import React, { useState, useEffect } from 'react';
import { Camera, Trash2, Check, User } from 'lucide-react';
import { resizeAvatarToDataUrl } from '../webinar-landing/avatarUploadHelper';
import { normalizePhoneNoSpaces } from '../../utils/phoneFormat';
import './meet-participants-modal.css';

export default function MeetProfileModal({
  isOpen,
  initialName = '',
  initialPhone = '',
  initialAvatarUrl = '',
  onClose,
  onSave,
}) {
  const [name, setName] = useState(initialName);
  const [phone, setPhone] = useState(normalizePhoneNoSpaces(initialPhone));
  const [avatarUrl, setAvatarUrl] = useState(initialAvatarUrl);
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    if (isOpen) {
      setName(initialName);
      setPhone(normalizePhoneNoSpaces(initialPhone));
      setAvatarUrl(initialAvatarUrl);
      setErrorMsg('');
    }
  }, [isOpen, initialName, initialPhone, initialAvatarUrl]);

  if (!isOpen) return null;

  const handleFileChange = async (file) => {
    try {
      const dataUrl = await resizeAvatarToDataUrl(file, 200);
      setAvatarUrl(dataUrl);
      setErrorMsg('');
    } catch {
      setErrorMsg('Não foi possível carregar essa imagem.');
    }
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    const cleanName = name.trim();
    if (cleanName.length < 2) {
      setErrorMsg('Informe um nome com pelo menos 2 caracteres.');
      return;
    }
    onSave({ name: cleanName, phone: normalizePhoneNoSpaces(phone), avatarUrl });
  };

  return (
    <div className="meet-modal-backdrop" data-testid="meet-profile-modal-backdrop" role="dialog" aria-modal="true">
      <div
        className="meet-modal-card"
        data-testid="meet-profile-modal"
        style={{
          maxWidth: '440px',
          width: '100%',
          background: 'linear-gradient(180deg, #1b1f2a 0%, #141720 100%)',
          border: '1px solid rgba(255, 255, 255, 0.14)',
          borderRadius: '16px',
          padding: '24px',
          boxShadow: '0 24px 60px rgba(0, 0, 0, 0.78)',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '16px' }}>
          <User size={18} color="#60a5fa" />
          <h3 style={{ margin: 0, fontSize: '18px', fontWeight: 700, color: '#f8fafc' }}>Minhas Informações</h3>
        </div>

        <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
          {/* Foto / Logo */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px', padding: '10px 12px', borderRadius: '10px', background: 'rgba(15, 23, 42, 0.7)', border: '1px solid rgba(148, 163, 184, 0.2)' }}>
            <div style={{ width: '48px', height: '48px', borderRadius: '50%', overflow: 'hidden', background: '#2563eb', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
              {avatarUrl ? (
                <img src={avatarUrl} alt="Avatar" data-testid="profile-modal-avatar-preview" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
              ) : (
                <Camera size={18} color="#ffffff" />
              )}
            </div>
            <div style={{ flex: 1 }}>
              <div style={{ fontSize: '12.5px', fontWeight: 600, color: '#f1f5f9' }}>Foto ou Logo</div>
              <div style={{ fontSize: '11.5px', color: '#94a3b8' }}>Exibida com câmera desligada</div>
            </div>
            <label style={{ padding: '6px 12px', borderRadius: '8px', background: '#2563eb', color: '#fff', fontSize: '12px', fontWeight: 600, cursor: 'pointer' }}>
              {avatarUrl ? 'Trocar' : 'Subir foto'}
              <input
                type="file"
                accept="image/*"
                data-testid="input-profile-avatar"
                style={{ display: 'none' }}
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) handleFileChange(f);
                  e.target.value = '';
                }}
              />
            </label>
            {avatarUrl && (
              <button
                type="button"
                onClick={() => setAvatarUrl('')}
                data-testid="btn-remove-profile-avatar"
                title="Remover foto"
                style={{ padding: '6px', borderRadius: '8px', border: '1px solid rgba(239, 68, 68, 0.35)', background: 'rgba(239, 68, 68, 0.14)', color: '#fca5a5', cursor: 'pointer', display: 'flex' }}
              >
                <Trash2 size={14} />
              </button>
            )}
          </div>

          <div>
            <label htmlFor="profile-name-input" style={{ display: 'block', fontSize: '12.5px', fontWeight: 600, color: '#cbd5e1', marginBottom: '6px' }}>
              Nome exibido na chamada
            </label>
            <input
              id="profile-name-input"
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value.slice(0, 60))}
              maxLength={60}
              data-testid="input-profile-name"
              style={{ width: '100%', boxSizing: 'border-box', padding: '10px 12px', borderRadius: '10px', border: '1px solid rgba(148, 163, 184, 0.3)', background: 'rgba(15, 23, 42, 0.85)', color: '#f8fafc', fontSize: '14px', outline: 'none' }}
            />
          </div>

          <div>
            <label htmlFor="profile-phone-input" style={{ display: 'block', fontSize: '12.5px', fontWeight: 600, color: '#cbd5e1', marginBottom: '6px' }}>
              WhatsApp (opcional)
            </label>
            <input
              id="profile-phone-input"
              type="tel"
              value={phone}
              onChange={(e) => setPhone(normalizePhoneNoSpaces(e.target.value))}
              placeholder="+5511999998888"
              data-testid="input-profile-phone"
              style={{ width: '100%', boxSizing: 'border-box', padding: '10px 12px', borderRadius: '10px', border: '1px solid rgba(148, 163, 184, 0.3)', background: 'rgba(15, 23, 42, 0.85)', color: '#f8fafc', fontSize: '14px', outline: 'none' }}
            />
          </div>

          {errorMsg && <div style={{ fontSize: '12.5px', color: '#fca5a5' }}>{errorMsg}</div>}

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', marginTop: '4px' }}>
            <button
              type="button"
              onClick={onClose}
              data-testid="btn-cancel-profile-modal"
              style={{ padding: '9px 16px', borderRadius: '9px', border: '1px solid rgba(148, 163, 184, 0.25)', background: 'transparent', color: '#cbd5e1', fontSize: '13px', fontWeight: 600, cursor: 'pointer' }}
            >
              Cancelar
            </button>
            <button
              type="submit"
              data-testid="btn-save-profile-modal"
              style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', padding: '9px 16px', borderRadius: '9px', border: 'none', background: '#2563eb', color: '#ffffff', fontSize: '13.5px', fontWeight: 700, cursor: 'pointer' }}
            >
              <Check size={15} />
              <span>Salvar Alterações</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
