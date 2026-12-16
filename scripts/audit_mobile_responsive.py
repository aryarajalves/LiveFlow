#!/usr/bin/env python3
"""
Auditoria Automatizada de Responsividade Mobile (LiveFlow / HotWebinar).
Abre as telas reais em emulação de celular (iPhone SE 375x667 e Android 360x800) via Playwright,
mede matematicamente overflow horizontal, elementos vazando à direita, object-fit de vídeo e altura
da tela, além de salvar screenshots para inspeção visual.

Uso:
  python scripts/audit_mobile_responsive.py --base-url http://localhost:7080 \
      --recorded-slug teta-de-vaca --meet-slug reuniao-com-crassus \
      --out-dir <pasta_saida>
"""
import argparse
import io
import json
import os
import sys
from typing import Any, Dict, List

from playwright.sync_api import sync_playwright

if hasattr(sys.stdout, "buffer"):
    sys.stdout = io.TextIOWrapper(sys.stdout.buffer, encoding="utf-8", errors="replace")
    sys.stderr = io.TextIOWrapper(sys.stderr.buffer, encoding="utf-8", errors="replace")

JS_MEASURE_LAYOUT = """
() => {
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const docEl = document.documentElement;
  const body = document.body;
  const scrollW = Math.max(docEl.scrollWidth, body ? body.scrollWidth : 0);
  const overflowing = [];
  const all = document.querySelectorAll('*');
  for (const el of all) {
    const style = window.getComputedStyle(el);
    if (style.display === 'none' || style.visibility === 'hidden' || parseFloat(style.opacity) === 0) continue;
    const rect = el.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) continue;
    // Ignora elementos intencionalmente decorativos com pointer-events: none atrás
    if (style.pointerEvents === 'none' && style.position === 'absolute') continue;
    if (rect.right > vw + 2) {
      overflowing.push({
        tag: el.tagName.toLowerCase(),
        cls: (typeof el.className === 'string' ? el.className : '').trim().slice(0, 80),
        testId: el.getAttribute('data-testid') || '',
        width: Math.round(rect.width),
        left: Math.round(rect.left),
        right: Math.round(rect.right),
        overflowPx: Math.round(rect.right - vw),
        text: (el.innerText || '').trim().replace(/\\s+/g, ' ').slice(0, 50),
      });
    }
  }
  overflowing.sort((a, b) => b.overflowPx - a.overflowPx);
  const video = document.querySelector('video');
  const videoInfo = video ? {
    objectFit: window.getComputedStyle(video).objectFit,
    width: Math.round(video.getBoundingClientRect().width),
    height: Math.round(video.getBoundingClientRect().height),
  } : null;

  const roomPage = document.querySelector('.webinar-room-page');
  const roomHeight = roomPage ? Math.round(roomPage.getBoundingClientRect().height) : null;

  return {
    vw,
    vh,
    scrollW,
    horizontalOverflowPx: Math.max(0, scrollW - vw),
    overflowingCount: overflowing.length,
    topOverflowing: overflowing.slice(0, 8),
    videoInfo,
    roomHeight,
  };
}
"""


def audit_screen(page, name: str, out_dir: str) -> Dict[str, Any]:
    page.wait_for_timeout(700)
    metrics = page.evaluate(JS_MEASURE_LAYOUT)
    shot_path = os.path.join(out_dir, f"{name}.png")
    page.screenshot(path=shot_path, full_page=False)
    metrics["name"] = name
    metrics["screenshot"] = shot_path
    return metrics


def run_audit(base_url: str, recorded_slug: str, meet_slug: str, out_dir: str, width: int, height: int) -> List[Dict[str, Any]]:
    os.makedirs(out_dir, exist_ok=True)
    results: List[Dict[str, Any]] = []

    with sync_playwright() as p:
        browser = p.chromium.launch(headless=True)
        context = browser.new_context(
            viewport={"width": width, "height": height},
            is_mobile=True,
            has_touch=True,
            device_scale_factor=2,
            permissions=["camera", "microphone"],
        )
        page = context.new_page()

        # 1. Tela de Login
        page.goto(f"{base_url}/", wait_until="networkidle")
        results.append(audit_screen(page, f"01_login_{width}x{height}", out_dir))

        # 2. Landing Page / Pré-Entrada da Live Gravada
        page.goto(f"{base_url}/live?slug={recorded_slug}", wait_until="networkidle")
        page.wait_for_timeout(600)
        results.append(audit_screen(page, f"02_recorded_landing_{width}x{height}", out_dir))

        # 3. Entra na Sala da Live Gravada (Chat Aberto)
        try:
            name_input = page.locator('[data-testid="input-attendee-name"], [data-testid="meet-name-input"]').first
            phone_input = page.locator('[data-testid="input-attendee-phone"], [data-testid="meet-phone-input"]').first
            email_input = page.locator('[data-testid="input-attendee-email"], [data-testid="meet-email-input"]').first
            if name_input.is_visible(timeout=2000):
                name_input.fill("Teste Mobile")
            if phone_input.is_visible(timeout=1000):
                phone_input.fill("85988146141")
            if email_input.is_visible(timeout=1000):
                email_input.fill("mobile-audit@teste.com")
            submit_btn = page.locator('[data-testid="submit-registration-btn"], [data-testid="meet-join-btn"]').first
            if submit_btn.is_visible(timeout=2000):
                submit_btn.click()
                page.wait_for_timeout(1500)
        except Exception as exc:
            print(f"[AVISO] Não foi possível enviar formulário da live gravada: {exc}")

        results.append(audit_screen(page, f"03_recorded_room_chat_open_{width}x{height}", out_dir))

        # 4. Fecha o Chat na Sala da Live Gravada
        try:
            collapse_btn = page.locator('.chat-collapse-btn, [data-testid="btn-collapse-chat"]').first
            if collapse_btn.is_visible(timeout=2000):
                collapse_btn.click()
                page.wait_for_timeout(500)
                results.append(audit_screen(page, f"04_recorded_room_chat_closed_{width}x{height}", out_dir))
        except Exception as exc:
            print(f"[AVISO] Não foi possível recolher o chat: {exc}")

        # 5. Pré-Entrada do LiveFlow Meet (Reunião ao Vivo)
        if meet_slug:
            page.goto(f"{base_url}/live?slug={meet_slug}", wait_until="networkidle")
            page.wait_for_timeout(800)
            results.append(audit_screen(page, f"05_meet_prejoin_{width}x{height}", out_dir))

            # 6. Entra na Sala do LiveFlow Meet
            try:
                m_name = page.locator('[data-testid="meet-name-input"], [data-testid="input-attendee-name"]').first
                m_phone = page.locator('[data-testid="meet-phone-input"], [data-testid="input-attendee-phone"]').first
                m_email = page.locator('[data-testid="meet-email-input"], [data-testid="input-attendee-email"]').first
                if m_name.is_visible(timeout=2000):
                    m_name.fill("Host Mobile")
                if m_phone.is_visible(timeout=1000):
                    m_phone.fill("85988146141")
                if m_email.is_visible(timeout=1000):
                    m_email.fill("host-mobile@teste.com")
                m_btn = page.locator('[data-testid="btn-join-meet-now"], [data-testid="meet-join-btn"], [data-testid="submit-registration-btn"], button[type="submit"]').first
                if m_btn.is_visible(timeout=2000):
                    m_btn.scroll_into_view_if_needed()
                    m_btn.click()
                    page.wait_for_timeout(2000)
                results.append(audit_screen(page, f"06_meet_live_room_{width}x{height}", out_dir))
            except Exception as exc:
                print(f"[AVISO] Não foi possível entrar no Meet: {exc}")

        # 7. Painel Admin logado (se credenciais forem passadas via env AUDIT_ADMIN_EMAIL / AUDIT_ADMIN_PASSWORD)
        admin_email = os.getenv("AUDIT_ADMIN_EMAIL", "").strip().strip('"').strip("'")
        admin_password = os.getenv("AUDIT_ADMIN_PASSWORD", "").strip().strip('"').strip("'")
        if admin_email and admin_password:
            try:
                page.goto(f"{base_url}/", wait_until="networkidle")
                page.locator('[data-testid="login-email-input"]').fill(admin_email)
                page.locator('[data-testid="login-password-input"]').fill(admin_password)
                page.locator('[data-testid="login-submit-btn"]').click()
                page.wait_for_timeout(1800)
                results.append(audit_screen(page, f"07_admin_dashboard_{width}x{height}", out_dir))
            except Exception as exc:
                print(f"[AVISO] Não foi possível auditar Painel Admin: {exc}")

        browser.close()

    return results


def main():
    parser = argparse.ArgumentParser(description="Auditoria Mobile LiveFlow via Playwright")
    parser.add_argument("--base-url", default="http://localhost:7080")
    parser.add_argument("--recorded-slug", default="teta-de-vaca")
    parser.add_argument("--meet-slug", default="reuniao-com-crassus")
    parser.add_argument("--out-dir", required=True)
    parser.add_argument("--width", type=int, default=375)
    parser.add_argument("--height", type=int, default=667)
    args = parser.parse_args()

    results = run_audit(args.base_url, args.recorded_slug, args.meet_slug, args.out_dir, args.width, args.height)
    report_path = os.path.join(args.out_dir, "report.json")
    with open(report_path, "w", encoding="utf-8") as f:
        json.dump(results, f, ensure_ascii=False, indent=2)

    print("\n" + "=" * 72)
    print(f"📱 RELATÓRIO DE AUDITORIA MOBILE ({args.width}x{args.height})")
    print("=" * 72)
    has_failure = False
    for r in results:
        status = "OK" if r["horizontalOverflowPx"] == 0 and r["overflowingCount"] == 0 else "FALHA"
        if status == "FALHA":
            has_failure = True
        print(
            f"[{status}] {r['name']} | scrollW={r['scrollW']}/{r['vw']} "
            f"(+{r['horizontalOverflowPx']}px) | vazando={r['overflowingCount']} "
            f"| roomH={r['roomHeight']} | video={r['videoInfo']}"
        )
        for item in r["topOverflowing"][:4]:
            print(
                f"   -> <{item['tag']} class='{item['cls']}' testid='{item['testId']}'> "
                f"right={item['right']} (+{item['overflowPx']}px, w={item['width']}) '{item['text']}'"
            )

    print(f"\nRelatório salvo em: {report_path}")
    sys.exit(1 if has_failure else 0)


if __name__ == "__main__":
    main()
