"""V4 email HTML (type 04 prototype). Images carry the Montserrat artwork; live text is Arial on colour-locked cells."""
import sys
NAVY, NAVY2, OFF, MUTED, SKY_T, DIV = '#0E2346', '#173459', '#F4F7FC', '#B8C9DF', '#8FCDF5', '#34506C'
A = '{{ params.asset_base_url }}'

def cell(bg, inner, pad='0'):
    sw = 'sw-0e2346' if bg == NAVY else 'sw-173459'
    return (f'<tr><td bgcolor="{bg}" style="background:{bg};background-image:url({A}/v4/{sw}.png);background-repeat:repeat;padding:{pad}">'
            f'{inner}</td></tr>')

def img(name, w, h, alt, href=None):
    t = f'<img src="{A}/v4/{name}.png" width="{w}" height="{h}" alt="{alt}" style="display:block;width:100%;max-width:{w}px;height:auto;border:0;outline:none">'
    return f'<a href="{href}" style="text-decoration:none">{t}</a>' if href else t

F = "font-family:Arial,Helvetica,sans-serif"

def row(label, val, big=False):
    vs = f'font-size:30px;line-height:36px;font-weight:700;color:{SKY_T}' if big else f'font-size:16px;line-height:24px;font-weight:700;color:{OFF}'
    ls = f'font-size:{18 if big else 16}px;line-height:24px;font-weight:{700 if big else 400};color:{OFF}'
    bt = '' if big else f'border-bottom:1px solid {DIV};'
    return (f'<tr><td style="{F};{ls};padding:12px 0;{bt}">{label}</td>'
            f'<td align="right" style="{F};{vs};padding:12px 0;{bt}white-space:nowrap">{val}</td></tr>')

def email_04(lang, k):
    es = lang == 'es'
    T = dict(
        title=k['title_es'] if es else k['title_en'], pre=k['pre_es'] if es else k['pre_en'],
        heading='Más de tu hogar, resuelto.' if es else 'Your home. More handled.',
        eyebrow='TU MEMBRESÍA' if es else 'YOUR MEMBERSHIP',
        noprice='Consulta el precio mensual exacto de tus servicios en tu cuenta Tidy.' if es else 'See the exact monthly price for your services in your Tidy account.',
        close='Tu hogar merece su propio equipo. Disfruta más tiempo para lo que de verdad importa.' if es else 'Your home deserves a team of its own. Get more time for the things that matter.',
        disc=k['disc_es'] if es else k['disc_en'],
        slogan='Más vida. Menos tareas.' if es else 'More life. Less chores.',
        care='Atención al cliente de Tidy' if es else 'Tidy Customer Care',
        prefs='Preferencias de correo' if es else 'Email preferences', unsub='Dejar de recibir correos' if es else 'Unsubscribe', priv='Privacidad' if es else 'Privacy',
        total='Total mensual' if es else 'Monthly total',
    )
    rows = ''.join(row(lbl_es if es else lbl_en, '{{ params.%s }}' % p) for lbl_en, lbl_es, p in k['lines'])
    rows += row(T['total'], '{{ params.combined_monthly_display }}', big=True)
    live = (f'<div style="{F};font-size:24px;line-height:30px;font-weight:700;color:{OFF}">{T["heading"]}</div>'
            f'<div style="{F};font-size:12px;line-height:18px;font-weight:700;letter-spacing:2px;color:{SKY_T};padding-top:14px">{T["eyebrow"]}</div>'
            '{% if params.price_verified %}'
            f'<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin-top:6px">{rows}</table>'
            '{% else %}'
            f'<div style="{F};font-size:16px;line-height:24px;color:{OFF};padding-top:10px">{T["noprice"]}</div>'
            '{% endif %}')
    foot = (f'<div style="{F};font-size:22px;line-height:28px;font-weight:700;color:{OFF}">{T["slogan"]}</div>'
            f'<div style="{F};font-size:14px;line-height:22px;color:{OFF};padding-top:8px">{T["care"]} · <a href="https://jointidy.co" style="color:{OFF};text-decoration:underline">jointidy.co</a></div>'
            f'<div style="{F};font-size:12px;line-height:20px;color:{MUTED};padding-top:8px"><a href="{{{{ params.preferences_url }}}}" style="color:{MUTED}">{T["prefs"]}</a> · '
            f'<a href="{{{{ params.unsubscribe_url }}}}" style="color:{MUTED}">{T["unsub"]}</a> · <a href="{{{{ params.privacy_url }}}}" style="color:{MUTED}">{T["priv"]}</a></div>'
            f'<div style="{F};font-size:12px;line-height:18px;color:{MUTED};padding-top:8px">Tidy Home Concierge LLC · 2121 Biscayne Blvd #1532, Miami, FL 33137</div>')
    ctas = ('{% if params.price_verified %}' + img(f'cta-04-{lang}', 520, 56, k['cta_es'] if es else k['cta_en'], '{{ params.recommendation_url }}') +
            '{% else %}' + img(f'cta-price-{lang}', 520, 56, 'Ver mi precio exacto' if es else 'See my exact price', '{{ params.recommendation_url }}') + '{% endif %}')
    body = (cell(NAVY, img('hdr', 600, 72, 'Tidy Home Concierge')) +
            cell(NAVY, img(f'hero-04-{lang}', 600, 270, k['hero_alt_es'] if es else k['hero_alt_en'])) +
            cell(NAVY, img(k['photo'], 600, 320, '')) +
            cell(NAVY, live, '28px 32px 8px') +
            cell(NAVY, img(f'bn-extra1-{lang}', 600, 80, '+ 1 extra premium sin costo cada mes' if es else '+ 1 free premium extra every month')) +
            cell(NAVY, f'<div style="{F};font-size:16px;line-height:24px;color:{OFF}">{T["close"]}</div>', '28px 32px 20px') +
            cell(NAVY, ctas, '0 40px 16px') +
            cell(NAVY, f'<div style="{F};font-size:12px;line-height:18px;color:{MUTED}">{T["disc"]}</div>', '0 32px 28px') +
            cell(NAVY2, foot, '28px 32px 32px'))
    return (f'<!DOCTYPE html><html lang="{lang}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">'
            f'<meta name="color-scheme" content="light only"><meta name="supported-color-schemes" content="light only"><title>{T["title"]}</title>'
            f'<style>body{{margin:0;padding:0;background:{NAVY}}}a{{color:inherit}}</style></head>'
            f'<body style="margin:0;padding:0;background:{NAVY}">'
            f'<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:transparent">{T["pre"]}</div>'
            f'<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="{NAVY}" style="background:{NAVY};background-image:url({A}/v4/sw-0e2346.png)"><tr><td align="center">'
            f'<table role="presentation" width="600" cellpadding="0" cellspacing="0" border="0" style="width:100%;max-width:600px">{body}</table>'
            '</td></tr></table></body></html>')

K = dict(title_en='More time for what matters.', title_es='Más tiempo para lo que de verdad importa.',
         pre_en='Choose a free premium extra every month.', pre_es='Elige un extra premium sin costo cada mes.',
         hero_alt_en="You live here. You don't work here.", hero_alt_es='Tu casa es para vivirla. No para trabajarla.',
         photo='photo-family', cta_en='Expand my home team', cta_es='Ampliar el equipo de mi hogar',
         lines=[('House cleaning', 'Limpieza del hogar', 'home_monthly_display'), ('Lawn care', 'Cuidado de la grama', 'lawn_monthly_display')],
         disc_en='Eligible extras only. Monthly gifts do not roll over. Lawn service is subject to measurement and approval before billing.',
         disc_es='Solo extras elegibles. Los regalos mensuales no se acumulan. El servicio de grama está sujeto a medición y aprobación antes del cobro.')

if __name__ == '__main__':
    for lang in ('en', 'es'):
        open(f'out/{lang}-04-second-home-to-lawn.html', 'w').write(email_04(lang, K))
    print('ok')
