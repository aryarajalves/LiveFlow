import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import WebinarPixelsTab from './WebinarPixelsTab';

describe('WebinarPixelsTab (Pixels & Rastreamento)', () => {
  it('permite configurar Meta Pixel, GTM e TikTok Pixel e valida formatos inválidos', () => {
    const onChange = vi.fn();
    const { rerender } = render(
      <WebinarPixelsTab
        trackingPixels={{ meta_pixel_id: '', gtm_id: '', tiktok_pixel_id: '' }}
        onChangeTrackingPixels={onChange}
      />
    );

    fireEvent.change(screen.getByTestId('input-meta-pixel-id'), { target: { value: '123456789012345' } });
    expect(onChange).toHaveBeenCalledWith(expect.objectContaining({ meta_pixel_id: '123456789012345' }));

    fireEvent.change(screen.getByTestId('input-gtm-id'), { target: { value: 'GTM-TEST123' } });
    expect(onChange).toHaveBeenCalledWith(expect.objectContaining({ gtm_id: 'GTM-TEST123' }));

    rerender(
      <WebinarPixelsTab
        trackingPixels={{ meta_pixel_id: 'abc', gtm_id: 'INVALIDO', tiktok_pixel_id: '' }}
        onChangeTrackingPixels={onChange}
      />
    );

    expect(screen.getByText(/Informe apenas números/i)).toBeInTheDocument();
    expect(screen.getByText(/Formato esperado: GTM-XXXXXXX/i)).toBeInTheDocument();
  });
});
