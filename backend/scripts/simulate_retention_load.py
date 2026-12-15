"""
Script local de simulação de audiência (400 leads) para visualizar a curva
de Retenção & Funil da Live evoluindo em tempo real.

Uso (dentro do contêiner backend):
  python scripts/simulate_retention_load.py
  python scripts/simulate_retention_load.py --total 400 --ondas 20 --intervalo 2
  python scripts/simulate_retention_load.py --limpar
"""
import argparse
from datetime import datetime, timezone
import os
import random
import sys
import time

sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "..")))

import app.models.user  # noqa: F401 - registra mapper User para relacionamentos ORM
from app.core.database import SessionLocal
from app.models.webinar import Webinar, WebinarAttendee

SIMULATION_UTM_TAG = "simulacao_teste"

FIRST_NAMES = [
    "Ana", "Beatriz", "Camila", "Daniela", "Eduarda", "Fernanda", "Gabriela",
    "Helena", "Isabela", "Juliana", "Karina", "Larissa", "Mariana", "Natália",
    "Patrícia", "Rafaela", "Sabrina", "Tatiane", "Vanessa", "Yasmin",
    "Bruno", "Carlos", "Diego", "Eduardo", "Felipe", "Gabriel", "Henrique",
    "João", "Lucas", "Mateus", "Pedro", "Rafael", "Thiago", "Vinícius",
]

LAST_NAMES = [
    "Silva", "Santos", "Oliveira", "Souza", "Rodrigues", "Ferreira", "Alves",
    "Pereira", "Lima", "Gomes", "Costa", "Ribeiro", "Martins", "Carvalho",
    "Almeida", "Lopes", "Soares", "Fernandes", "Vieira", "Barbosa",
]

DDDS = ["11", "21", "31", "41", "51", "61", "71", "81", "85"]


def _resolve_recorded_webinar(db, webinar_id=None):
    if webinar_id is not None:
        return db.query(Webinar).filter(Webinar.id == webinar_id).first()

    active = (
        db.query(Webinar)
        .filter(Webinar.transmission_type == "recorded", Webinar.status == "active")
        .order_by(Webinar.id.desc())
        .first()
    )
    if active:
        return active

    return (
        db.query(Webinar)
        .filter(Webinar.transmission_type == "recorded")
        .order_by(Webinar.id.desc())
        .first()
    )


def _clear_simulation_leads(db, webinar_id=None) -> int:
    q = db.query(WebinarAttendee).filter(WebinarAttendee.utm_source == SIMULATION_UTM_TAG)
    if webinar_id is not None:
        q = q.filter(WebinarAttendee.webinar_id == webinar_id)
    removed = q.delete(synchronize_session=False)
    db.commit()
    return int(removed or 0)


def _pick_target_profile(total_duration: int, offer_trigger: int) -> tuple[int, bool, bool]:
    """Retorna (watch_target_seconds, will_click_offer, will_click_whatsapp)."""
    r = random.random()
    if r < 0.18:
        # Abandono inicial (0% a 15% do vídeo)
        target = random.randint(10, max(30, int(total_duration * 0.15)))
    elif r < 0.38:
        # Abandono no meio (16% a 48% do vídeo)
        low = max(35, int(total_duration * 0.16))
        high = max(low + 10, int(total_duration * 0.48))
        target = random.randint(low, high)
    elif r < 0.65:
        # Chega até a região do pitch/oferta (50% a 84%)
        low = max(offer_trigger, int(total_duration * 0.50))
        high = max(low + 15, int(total_duration * 0.84))
        target = min(total_duration, random.randint(low, high))
    else:
        # Assiste até o final (85% a 100%)
        low = max(offer_trigger, int(total_duration * 0.85))
        target = random.randint(min(low, total_duration), total_duration)

    reached_offer = target >= offer_trigger
    will_click_offer = reached_offer and (random.random() < 0.32)
    will_click_whatsapp = reached_offer and (random.random() < 0.14)
    return target, will_click_offer, will_click_whatsapp


def run_simulation(total: int, waves: int, interval_sec: float, webinar_id=None):
    db = SessionLocal()
    try:
        webinar = _resolve_recorded_webinar(db, webinar_id=webinar_id)
        if not webinar:
            print("❌ Nenhum webinar gravado encontrado no banco.")
            sys.exit(1)

        total_duration = max(120, int(webinar.duration_seconds or 2700))
        if isinstance(webinar.video_transcript, list) and webinar.video_transcript and total_duration == 2700:
            t_sec = int(round(max(float(s.get("end") or s.get("start") or 0) for s in webinar.video_transcript if isinstance(s, dict))))
            if t_sec > 0:
                total_duration = t_sec
        offer_trigger = int(webinar.offers[0].trigger_seconds) if webinar.offers else int(total_duration * 0.55)
        offer_trigger = max(30, min(offer_trigger, total_duration))

        removed = _clear_simulation_leads(db, webinar_id=webinar.id)
        if removed:
            print(f"🧹 Limpeza prévia: {removed} leads de simulação anterior removidos.")

        print(
            f"🚀 Iniciando simulação no webinar #{webinar.id} '{webinar.title}' "
            f"(slug={webinar.slug}, duração={total_duration // 60}min, oferta={offer_trigger // 60}min)"
        )
        print(f"👥 Total: {total} leads | Ondas: {waves} | Intervalo: {interval_sec:.1f}s")

        safe_waves = max(1, waves)
        base_batch = total // safe_waves
        remainder = total % safe_waves

        active_plans = []  # lista de dicts {attendee, target, will_click_offer, will_click_whatsapp}
        created_count = 0

        for wave_idx in range(1, safe_waves + 1):
            batch_size = base_batch + (1 if wave_idx <= remainder else 0)
            now_utc = datetime.now(timezone.utc).replace(tzinfo=None)

            for _ in range(batch_size):
                created_count += 1
                name = f"{random.choice(FIRST_NAMES)} {random.choice(LAST_NAMES)}"
                ddd = random.choice(DDDS)
                phone = f"+55{ddd}9{random.randint(80000000, 99999999)}"
                email = f"sim_lead_{created_count:04d}@teste-simulacao.local"
                target, click_offer, click_wpp = _pick_target_profile(total_duration, offer_trigger)

                attendee = WebinarAttendee(
                    webinar_id=webinar.id,
                    name=name,
                    email=email,
                    phone=phone,
                    session_type="instant",
                    watch_time_seconds=random.randint(5, min(45, target)),
                    clicked_offer=False,
                    clicked_support_whatsapp=False,
                    utm_source=SIMULATION_UTM_TAG,
                    created_at=now_utc,
                )
                db.add(attendee)
                active_plans.append({
                    "attendee": attendee,
                    "target": target,
                    "click_offer": click_offer,
                    "click_wpp": click_wpp,
                })

            # Avança o progresso de todos os leads já na sala proporcionalmente à onda
            progress_ratio = wave_idx / safe_waves
            for plan in active_plans:
                att = plan["attendee"]
                target = plan["target"]
                if wave_idx == safe_waves:
                    next_sec = target
                else:
                    step_target = int(target * min(1.0, progress_ratio + random.uniform(0.05, 0.22)))
                    next_sec = max(int(att.watch_time_seconds or 0), min(target, step_target))
                att.watch_time_seconds = next_sec
                if next_sec >= offer_trigger:
                    if plan["click_offer"]:
                        att.clicked_offer = True
                    if plan["click_wpp"]:
                        att.clicked_support_whatsapp = True

            db.commit()

            reached_offer = sum(1 for p in active_plans if (p["attendee"].watch_time_seconds or 0) >= offer_trigger)
            clicked_offer = sum(1 for p in active_plans if p["attendee"].clicked_offer)
            clicked_wpp = sum(1 for p in active_plans if p["attendee"].clicked_support_whatsapp)
            print(
                f"📈 Onda {wave_idx:02d}/{safe_waves:02d} | "
                f"Inscritos: {created_count:3d}/{total} | "
                f"Viram Oferta: {reached_offer:3d} | "
                f"Clicaram Link: {clicked_offer:3d} | "
                f"WhatsApp: {clicked_wpp:2d}",
                flush=True,
            )

            if wave_idx < safe_waves and interval_sec > 0:
                time.sleep(interval_sec)

        print("✅ Simulação concluída! Para remover os dados fictícios depois, rode com --limpar.")
    finally:
        db.close()


def main():
    parser = argparse.ArgumentParser(description="Simulação de 400 leads na Retenção & Funil do HotWebinar.")
    parser.add_argument("--total", type=int, default=400, help="Total de leads simulados (padrão: 400)")
    parser.add_argument("--ondas", type=int, default=20, help="Quantidade de ondas progressivas (padrão: 20)")
    parser.add_argument("--intervalo", type=float, default=2.0, help="Segundos entre ondas (padrão: 2.0)")
    parser.add_argument("--webinar-id", type=int, default=None, help="ID específico do webinar (opcional)")
    parser.add_argument("--limpar", action="store_true", help="Remove todos os leads de simulação (utm_source=simulacao_teste)")
    args = parser.parse_args()

    if args.limpar:
        db = SessionLocal()
        try:
            removed = _clear_simulation_leads(db, webinar_id=args.webinar_id)
            print(f"🧹 {removed} lead(s) de simulação removidos com sucesso.")
        finally:
            db.close()
        return

    run_simulation(
        total=max(1, args.total),
        waves=max(1, args.ondas),
        interval_sec=max(0.0, args.intervalo),
        webinar_id=args.webinar_id,
    )


if __name__ == "__main__":
    main()
