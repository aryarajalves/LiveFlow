import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import VideoUploadProgressModal from './VideoUploadProgressModal';

describe('VideoUploadProgressModal Component', () => {
  it('não deve renderizar nada quando isOpen for false', () => {
    const { container } = render(
      <VideoUploadProgressModal
        isOpen={false}
        fileName="minha-aula.mp4"
        fileSize={104857600}
        loadedBytes={52428800}
        percent={50}
        onCancel={vi.fn()}
      />
    );
    expect(container.firstChild).toBeNull();
  });

  it('deve renderizar o popup com o título, nome do arquivo e cálculo de MB e porcentagem', () => {
    const mockCancel = vi.fn();
    render(
      <VideoUploadProgressModal
        isOpen={true}
        fileName="minha-aula.mp4"
        fileSize={104857600} // 100 MB
        loadedBytes={41943040} // 40 MB
        percent={40}
        status="uploading"
        onCancel={mockCancel}
      />
    );

    expect(screen.getByTestId('upload-progress-backdrop')).toBeInTheDocument();
    expect(screen.getByTestId('upload-progress-card')).toBeInTheDocument();
    expect(screen.getByText('Enviando Vídeo para o Backblaze B2')).toBeInTheDocument();
    expect(screen.getByText('minha-aula.mp4')).toBeInTheDocument();
    expect(screen.getByText(/40.0 MB de 100.0 MB/i)).toBeInTheDocument();
    expect(screen.getByText('40%')).toBeInTheDocument();

    const fillBar = screen.getByTestId('upload-progress-fill');
    expect(fillBar).toHaveStyle('width: 40%');

    // Ao clicar em cancelar envio
    const cancelBtn = screen.getByTestId('btn-upload-cancel');
    expect(cancelBtn).toHaveTextContent('Cancelar Envio');
    fireEvent.click(cancelBtn);
    expect(mockCancel).toHaveBeenCalledTimes(1);
  });

  it('deve exibir estado de sucesso com 100% e botão de Concluir', () => {
    render(
      <VideoUploadProgressModal
        isOpen={true}
        fileName="aula-final.mp4"
        fileSize={52428800}
        loadedBytes={52428800}
        percent={100}
        status="success"
        onCancel={vi.fn()}
      />
    );

    expect(screen.getByText('Vídeo Enviado com Sucesso!')).toBeInTheDocument();
    expect(screen.getByText('100%')).toBeInTheDocument();
    expect(screen.getByTestId('btn-upload-cancel')).toHaveTextContent('Concluir');
  });

  it('deve exibir mensagem de erro amigável quando status for error', () => {
    render(
      <VideoUploadProgressModal
        isOpen={true}
        fileName="aula.mp4"
        fileSize={10485760}
        loadedBytes={1048576}
        percent={10}
        status="error"
        errorMessage="Falha de conexão com a nuvem Backblaze B2."
        onCancel={vi.fn()}
      />
    );

    expect(screen.getByText('Falha no Envio do Vídeo')).toBeInTheDocument();
    expect(screen.getByTestId('upload-error-banner')).toBeInTheDocument();
    expect(screen.getByText('Falha de conexão com a nuvem Backblaze B2.')).toBeInTheDocument();
    expect(screen.getByTestId('btn-upload-cancel')).toHaveTextContent('Fechar');
  });

  it('deve renderizar o cronômetro, velocidade de upload e tempo estimado restante (ETA)', () => {
    render(
      <VideoUploadProgressModal
        isOpen={true}
        fileName="video-aula.mp4"
        fileSize={24850000} // ~23.7 MB
        loadedBytes={12425000} // ~11.8 MB
        percent={50}
        elapsedSeconds={15}
        speedBytesPerSec={1572864} // 1.5 MB/s
        etaSeconds={8}
        status="uploading"
        onCancel={vi.fn()}
      />
    );

    expect(screen.getByTestId('upload-stat-elapsed')).toBeInTheDocument();
    expect(screen.getByTestId('upload-stat-elapsed')).toHaveTextContent('00:15');
    expect(screen.getByTestId('upload-stat-speed')).toBeInTheDocument();
    expect(screen.getByTestId('upload-stat-speed')).toHaveTextContent('1.5 MB/s');
    expect(screen.getByTestId('upload-stat-eta')).toBeInTheDocument();
    expect(screen.getByTestId('upload-stat-eta')).toHaveTextContent('~8s restantes');
  });

  it('deve formatar adequadamente velocidades em KB/s e tempos em minutos restantes', () => {
    render(
      <VideoUploadProgressModal
        isOpen={true}
        fileName="video-grande.mp4"
        fileSize={104857600}
        loadedBytes={10485760}
        percent={10}
        elapsedSeconds={75}
        speedBytesPerSec={512000} // ~500 KB/s
        etaSeconds={185} // ~3m 5s
        status="uploading"
        onCancel={vi.fn()}
      />
    );

    expect(screen.getByTestId('upload-stat-elapsed')).toHaveTextContent('01:15');
    expect(screen.getByTestId('upload-stat-speed')).toHaveTextContent('500 KB/s');
    expect(screen.getByTestId('upload-stat-eta')).toHaveTextContent('~3m 5s restantes');
  });

  it('deve iniciar em segundo plano sem backdrop quando defaultMinimized for true e permitir expandir/minimizar', () => {
    render(
      <VideoUploadProgressModal
        isOpen={true}
        fileName="video-2plano.mp4"
        fileSize={52428800}
        loadedBytes={10485760}
        percent={20}
        status="uploading"
        defaultMinimized={true}
        onCancel={vi.fn()}
      />
    );

    expect(screen.getByTestId('upload-background-widget')).toBeInTheDocument();
    expect(screen.queryByTestId('upload-progress-backdrop')).not.toBeInTheDocument();

    fireEvent.click(screen.getByTestId('btn-upload-expand'));
    expect(screen.getByTestId('upload-progress-backdrop')).toBeInTheDocument();

    fireEvent.click(screen.getByTestId('btn-upload-minimize'));
    expect(screen.getByTestId('upload-background-widget')).toBeInTheDocument();
  });
});
