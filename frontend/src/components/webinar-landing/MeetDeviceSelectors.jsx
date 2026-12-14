import React, { useState, useEffect, useRef } from 'react';
import { Mic, Video, ChevronDown, Check, Volume2 } from 'lucide-react';
import './meet-device-selectors.css';

export default function MeetDeviceSelectors({
  hasPermission = false,
  stream,
  onDeviceChange,
}) {
  const [audioInputs, setAudioInputs] = useState([]);
  const [audioOutputs, setAudioOutputs] = useState([]);
  const [videoInputs, setVideoInputs] = useState([]);

  const [selectedAudioInput, setSelectedAudioInput] = useState('');
  const [selectedAudioOutput, setSelectedAudioOutput] = useState('');
  const [selectedVideoInput, setSelectedVideoInput] = useState('');

  const [activeDropdown, setActiveDropdown] = useState(null); // 'audioinput' | 'audiooutput' | 'videoinput' | null
  const containerRef = useRef(null);

  // Enumera todos os dispositivos de mídia conectados
  const updateDeviceList = async () => {
    if (!navigator.mediaDevices || !navigator.mediaDevices.enumerateDevices) return;
    try {
      const devices = await navigator.mediaDevices.enumerateDevices();
      const aIn = devices.filter((d) => d.kind === 'audioinput');
      const aOut = devices.filter((d) => d.kind === 'audiooutput');
      const vIn = devices.filter((d) => d.kind === 'videoinput');

      setAudioInputs(aIn);
      setAudioOutputs(aOut);
      setVideoInputs(vIn);

      if (aIn.length > 0 && !selectedAudioInput) {
        setSelectedAudioInput(aIn[0].deviceId || 'default');
      }
      if (aOut.length > 0 && !selectedAudioOutput) {
        setSelectedAudioOutput(aOut[0].deviceId || 'default');
      }
      if (vIn.length > 0 && !selectedVideoInput) {
        setSelectedVideoInput(vIn[0].deviceId || 'default');
      }
    } catch {
      // Falha silenciosa
    }
  };

  useEffect(() => {
    updateDeviceList();
    if (navigator.mediaDevices && navigator.mediaDevices.addEventListener) {
      navigator.mediaDevices.addEventListener('devicechange', updateDeviceList);
      return () => {
        navigator.mediaDevices.removeEventListener('devicechange', updateDeviceList);
      };
    }
  }, [hasPermission]);

  // Fecha dropdown ao clicar fora
  useEffect(() => {
    const handleClickOutside = (e) => {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setActiveDropdown(null);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const handleSelectAudioInput = (device) => {
    setSelectedAudioInput(device.deviceId);
    setActiveDropdown(null);
    if (onDeviceChange) {
      onDeviceChange('audioinput', device);
    }
  };

  const handleSelectAudioOutput = (device) => {
    setSelectedAudioOutput(device.deviceId);
    setActiveDropdown(null);
    if (onDeviceChange) {
      onDeviceChange('audiooutput', device);
    }
  };

  const handleSelectVideoInput = (device) => {
    setSelectedVideoInput(device.deviceId);
    setActiveDropdown(null);
    if (onDeviceChange) {
      onDeviceChange('videoinput', device);
    }
  };

  const currentAudioInLabel =
    audioInputs.find((d) => d.deviceId === selectedAudioInput)?.label ||
    (audioInputs.length > 0 ? audioInputs[0].label || 'Microfone padrão' : 'Microfone padrão');

  const currentAudioOutLabel =
    audioOutputs.find((d) => d.deviceId === selectedAudioOutput)?.label ||
    (audioOutputs.length > 0 ? audioOutputs[0].label || 'Alto-falantes padrão' : 'Alto-falantes padrão');

  const currentVideoInLabel =
    videoInputs.find((d) => d.deviceId === selectedVideoInput)?.label ||
    (videoInputs.length > 0 ? videoInputs[0].label || 'Câmera padrão' : 'Câmera padrão');

  return (
    <div className="meet-device-pills-row" ref={containerRef} data-testid="meet-device-selectors">
      {/* 1. Seletor de Microfone */}
      <div className="meet-pill-dropdown-wrap">
        <button
          type="button"
          className={`meet-pill-badge ${activeDropdown === 'audioinput' ? 'is-open' : ''}`}
          onClick={() => setActiveDropdown(activeDropdown === 'audioinput' ? null : 'audioinput')}
          data-testid="btn-select-mic"
          title={`Microfone atual: ${currentAudioInLabel}`}
        >
          <Mic size={14} />
          <span className="meet-pill-text">{hasPermission ? currentAudioInLabel : 'Microfone padrão'}</span>
          <ChevronDown size={14} className="meet-pill-chevron" />
        </button>

        {activeDropdown === 'audioinput' && (
          <div className="meet-device-menu" data-testid="menu-mic-devices">
            <div className="meet-device-menu-title">Selecionar Microfone</div>
            {audioInputs.length === 0 ? (
              <div className="meet-device-option is-empty">Microfone padrão do sistema</div>
            ) : (
              audioInputs.map((d, idx) => (
                <button
                  key={d.deviceId || `mic-${idx}`}
                  type="button"
                  className={`meet-device-option ${selectedAudioInput === d.deviceId ? 'is-selected' : ''}`}
                  onClick={() => handleSelectAudioInput(d)}
                  data-testid={`option-mic-${idx}`}
                >
                  <span className="device-opt-label">{d.label || `Microfone ${idx + 1}`}</span>
                  {selectedAudioInput === d.deviceId && <Check size={14} className="device-check-icon" />}
                </button>
              ))
            )}
          </div>
        )}
      </div>

      {/* 2. Seletor de Alto-falantes / Saída */}
      <div className="meet-pill-dropdown-wrap">
        <button
          type="button"
          className={`meet-pill-badge ${activeDropdown === 'audiooutput' ? 'is-open' : ''}`}
          onClick={() => setActiveDropdown(activeDropdown === 'audiooutput' ? null : 'audiooutput')}
          data-testid="btn-select-speaker"
          title={`Saída de áudio atual: ${currentAudioOutLabel}`}
        >
          <Volume2 size={14} />
          <span className="meet-pill-text">{hasPermission ? currentAudioOutLabel : 'Alto-falantes padrão'}</span>
          <ChevronDown size={14} className="meet-pill-chevron" />
        </button>

        {activeDropdown === 'audiooutput' && (
          <div className="meet-device-menu" data-testid="menu-speaker-devices">
            <div className="meet-device-menu-title">Selecionar Alto-falantes</div>
            {audioOutputs.length === 0 ? (
              <div className="meet-device-option is-empty">Alto-falantes padrão do sistema</div>
            ) : (
              audioOutputs.map((d, idx) => (
                <button
                  key={d.deviceId || `spk-${idx}`}
                  type="button"
                  className={`meet-device-option ${selectedAudioOutput === d.deviceId ? 'is-selected' : ''}`}
                  onClick={() => handleSelectAudioOutput(d)}
                  data-testid={`option-speaker-${idx}`}
                >
                  <span className="device-opt-label">{d.label || `Alto-falante ${idx + 1}`}</span>
                  {selectedAudioOutput === d.deviceId && <Check size={14} className="device-check-icon" />}
                </button>
              ))
            )}
          </div>
        )}
      </div>

      {/* 3. Seletor de Câmera */}
      <div className="meet-pill-dropdown-wrap">
        <button
          type="button"
          className={`meet-pill-badge ${activeDropdown === 'videoinput' ? 'is-open' : ''}`}
          onClick={() => setActiveDropdown(activeDropdown === 'videoinput' ? null : 'videoinput')}
          data-testid="btn-select-camera"
          title={`Câmera atual: ${currentVideoInLabel}`}
        >
          <Video size={14} />
          <span className="meet-pill-text">{hasPermission ? currentVideoInLabel : 'Câmera padrão'}</span>
          <ChevronDown size={14} className="meet-pill-chevron" />
        </button>

        {activeDropdown === 'videoinput' && (
          <div className="meet-device-menu" data-testid="menu-camera-devices">
            <div className="meet-device-menu-title">Selecionar Câmera</div>
            {videoInputs.length === 0 ? (
              <div className="meet-device-option is-empty">Câmera padrão do sistema</div>
            ) : (
              videoInputs.map((d, idx) => (
                <button
                  key={d.deviceId || `cam-${idx}`}
                  type="button"
                  className={`meet-device-option ${selectedVideoInput === d.deviceId ? 'is-selected' : ''}`}
                  onClick={() => handleSelectVideoInput(d)}
                  data-testid={`option-cam-${idx}`}
                >
                  <span className="device-opt-label">{d.label || `Câmera ${idx + 1}`}</span>
                  {selectedVideoInput === d.deviceId && <Check size={14} className="device-check-icon" />}
                </button>
              ))
            )}
          </div>
        )}
      </div>
    </div>
  );
}
