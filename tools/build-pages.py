"""Build the static pages in /services/ and /events/ (and terms.html) from the data tables below.

Run from the project root:  python tools/build-pages.py
Edit SERVICES or EVENT_PAGES below, then run the script again. Do not hand-edit services/*.html or events/*.html.
A new /events/ page must also be added to admin/js/content-schema.js, sitemap.xml and the footer in index.html.

This is the built-in wording. Elements with data-c="…" can be changed in the admin console (Website → Pages);
js/page-content.js puts the saved text on the page. services/details.html is the shared page for categories
that were added in the console (/services/details?s=<key>).

Rules for the copy (CLAUDE.md): no invented prices, stats, client names, reviews or claims.
Everything here restates what the home page already says. Items the client must confirm are TODO comments.
"""
import html
import json
from pathlib import Path

SITE = 'https://funfolio-website.vercel.app'  # TODO: change when a custom domain is live (also index.html, sitemap.xml, robots.txt)
WA = '918860136503'
WA_DISPLAY = '+91 88601 36503'
ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / 'services'

EVENTS = ['Weddings', 'Mehendi and sangeet', 'Birthdays', 'Corporate events', "Kids' parties", 'Family celebrations']

# FAQ answers copied from index.html, so every page says the same thing.
FAQ = {
    'cost': ('How much does it cost?',
             'Every event is quoted individually, because it depends on the service, how long the stall runs, how many artists you need and where the event is. Fill in the booking form and we reply with a quote.'),
    'advance': ('How far in advance should we book?',
                'As early as you can. Popular dates, especially in wedding season, can fill up. Send an enquiry once you have a date and we will confirm availability.'),
    'space': ('What space and setup do you need at the venue?',
              'A small table area with good light and access to a power point is usually all we need. We will confirm the details for your venue when we reply.'),
    'travel': ('Do you travel outside my city or state?',
               'Yes, we take live art stalls to events across India. Choose your state in the form and we will talk through travel details with your quote.'),
    'combine': ('Can we combine more than one service at an event?',
                'Absolutely. Pick as many services as you like in the form, for example caricatures plus a glitter and gem bar, and we will plan them together.'),
    'skin': ('Are the glitter and gem materials skin-safe?',
             'Skin comfort matters to us. We will share the exact materials we use when we reply to your enquiry.'),
}

SERVICES = [
    {
        'key': 'caricature', 'slug': 'live-caricature-artist', 'name': 'Live Caricature Art',
        'title': 'Live Caricature Artist for Weddings & Events in India | Funfolio',
        'desc': 'Book a live caricature artist for your wedding, birthday or corporate event. Guests get a fun portrait drawn in minutes while they watch. Events across India.',
        'h1': 'Live caricature artist for weddings and events',
        'lead': 'Guests get a fun, exaggerated portrait drawn in minutes while they watch.',
        'body': [
            'A Funfolio caricature artist sets up a stall at your event and draws your guests one at a time. Each guest sits down, watches their portrait come together on paper, and takes it home at the end.',
            'Caricatures keep a queue of smiling guests around the stall all evening. They work for every age group, which makes them a favourite for weddings, family functions, office parties and kids’ birthdays.',
        ],
        'faqs': ['cost', 'advance', 'space', 'travel', 'combine'],
    },
    {
        'key': 'doodle', 'slug': 'live-doodle-art', 'name': 'Live Doodle Art',
        'title': 'Live Doodle Artist for Events & Weddings in India | Funfolio',
        'desc': 'Live doodle art at your event: quirky hand-drawn doodles personalised for each guest or couple. Book for weddings, birthdays and corporate events across India.',
        'h1': 'Live doodle art for events',
        'lead': 'Quirky hand-drawn doodles personalised for each guest or couple.',
        'body': [
            'A doodle artist draws a small, personal illustration for each guest, right there at the stall. A doodle can be about the guest, the couple, or a moment from the event.',
            'Doodles are quick, playful and easy to take home, so they suit busy events with many guests: weddings, corporate days, launches and birthday parties.',
        ],
        'faqs': ['cost', 'advance', 'space', 'travel', 'combine'],
    },
    {
        'key': 'copperplate', 'slug': 'copper-plate-calligraphy', 'name': 'Copper Plate Calligraphy',
        'title': 'Copper Plate Calligraphy for Weddings & Events | Funfolio',
        'desc': 'Copper plate calligraphy by Funfolio Events: elegant, classic lettering for names, invitations and keepsakes at weddings and events across India.',
        'h1': 'Copper plate calligraphy for weddings and events',
        'lead': 'Elegant, classic lettering for names, invitations and keepsakes.',
        'body': [
            'Copper plate is a formal script with fine strokes and flowing loops. Our calligraphers write names, short messages and details in this classic style, so every piece looks considered and personal.',
            'It suits weddings, engagements, anniversaries and formal corporate events, wherever an elegant, handwritten touch fits the mood.',
        ],
        'faqs': ['cost', 'advance', 'travel', 'combine'],
    },
    {
        'key': 'calligraphy', 'slug': 'live-calligraphy', 'name': 'Live Calligraphy',
        'title': 'Live Calligraphy Artist for Events in India | Funfolio',
        'desc': 'Book a live calligraphy stall: guest names and wishes written in beautiful script on the spot. For weddings, birthdays and corporate events across India.',
        'h1': 'Live calligraphy at your event',
        'lead': 'Names and wishes written in beautiful script on the spot.',
        'body': [
            'At a live calligraphy stall, a calligrapher writes each guest’s name or a short wish in decorative lettering while they wait. Guests leave with a personal keepsake made just for them.',
            'Live calligraphy fits weddings, birthdays, brand events and corporate gatherings, and pairs well with caricatures or doodles at the same event.',
        ],
        'faqs': ['cost', 'advance', 'space', 'travel', 'combine'],
    },
    {
        'key': 'glitter', 'slug': 'glitter-and-gem-bar', 'name': 'Live Glitter and Gem Bar',
        'title': 'Glitter & Gem Bar for Mehendi, Weddings & Parties | Funfolio',
        'desc': 'Book a live glitter and gem bar for your mehendi, sangeet, birthday or party. Sparkling glitter and gem art for faces at events across India.',
        'h1': 'Glitter and gem bar for weddings and parties',
        'lead': 'Sparkling glitter and gem art for faces, with safe, skin-friendly materials.',  # TODO client: confirm safety wording (same TODO as index.html)
        'body': [
            'At the glitter and gem bar, an artist decorates guests with glitter and gems in looks that match your event, from subtle sparkle to bold, colourful designs.',
            'It is a bright, photo-friendly stall that suits mehendi and sangeet functions, birthdays, kids’ parties and festive celebrations.',
        ],
        'faqs': ['skin', 'cost', 'advance', 'travel', 'combine'],
    },
    {
        'key': 'painting', 'slug': 'live-wedding-painting', 'name': 'Live Wedding Paintings',
        'title': 'Live Wedding Painter in India | Funfolio Events',
        'desc': 'Book a live wedding painter: an artist paints your ceremony or the couple live, a one-of-a-kind keepsake. Available for weddings across India.',
        'h1': 'Live wedding painting',
        'lead': 'An artist paints the ceremony or couple live, a one-of-a-kind keepsake.',
        'body': [
            'A live wedding painter sets up at your venue and paints a key moment of the day as it happens, such as the ceremony, the couple, or the decor. Guests can watch the painting grow through the event.',
            'At the end you keep an original painting of your own wedding, something no photo album can replace.',
        ],
        'faqs': ['cost', 'advance', 'travel', 'combine'],
    },
]

def svc(slug, text):
    return f'<a href="/services/{slug}">{text}</a>'


# Pages for searches about an occasion ("wedding entertainment", "birthday party activity"). 'body' is HTML.
# Funfolio runs art stalls; it does not plan whole events, so no page may claim that.
EVENT_PAGES = [
    {
        'key': 'weddings', 'name': 'Weddings',
        'title': 'Live Wedding Entertainment & Art Stalls in India | Funfolio',
        'desc': 'Live art stalls for Indian weddings: caricature artists, glitter and gem bar for mehendi, calligraphy and live wedding painting. Book for any function, across India.',
        'h1': 'Live art stalls for weddings',
        'lead': 'Give your guests something to do, watch and take home at every function, from mehendi to reception.',
        'body': f"""<p>Indian weddings run over several functions, and each one has a different mood. A live art stall gives guests something to enjoy between the ceremony, the food and the photos, and the artwork goes home with them.</p>
    <h2>Which stall suits which function</h2>
    <ul>
      <li><strong>Mehendi and haldi:</strong> a {svc('glitter-and-gem-bar', 'glitter and gem bar')} is bright and quick, and friends can get ready together.</li>
      <li><strong>Sangeet:</strong> a {svc('live-caricature-artist', 'live caricature artist')} or {svc('live-doodle-art', 'live doodle artist')} keeps guests laughing between performances.</li>
      <li><strong>Wedding ceremony:</strong> a {svc('live-wedding-painting', 'live wedding painter')} paints the couple or the ceremony as it happens.</li>
      <li><strong>Reception:</strong> {svc('live-calligraphy', 'live calligraphy')} turns guest names into keepsakes.</li>
      <li><strong>Invitations and place names:</strong> {svc('copper-plate-calligraphy', 'copper plate calligraphy')} gives them a classic, formal look.</li>
    </ul>
    <h2>Tips for planning</h2>
    <ul>
      <li>Place the stall where guests already pass, such as near the lounge or the entrance, but away from the loudest speakers.</li>
      <li>Tell us the guest count and the hours for each function. That decides how many artists you need.</li>
      <li>Ask for more than one stall if you expect a big crowd, so queues stay short.</li>
    </ul>""",
        'faqs': ['advance', 'space', 'travel', 'combine', 'cost'],
    },
    {
        'key': 'birthdays', 'name': 'Birthdays',
        'title': 'Birthday Party Activities: Live Art Stalls in India | Funfolio',
        'desc': 'Live art activities for birthday parties and kids’ parties: caricature artist, doodle art, glitter and gem bar and calligraphy. Guests take their art home. Across India.',
        'h1': 'Live art activities for birthday parties',
        'lead': 'A party activity that works for children and grown-ups, with a keepsake for every guest.',
        'body': f"""<p>At a birthday, guests are often of very different ages. Live art works for all of them: children love watching a drawing appear, and adults enjoy seeing themselves in it. The art doubles as a return gift.</p>
    <h2>Ideas by age</h2>
    <ul>
      <li><strong>Kids’ parties:</strong> a {svc('glitter-and-gem-bar', 'glitter and gem bar')} for sparkle, or {svc('live-doodle-art', 'doodle art')} drawn around each child.</li>
      <li><strong>Teen and adult birthdays:</strong> a {svc('live-caricature-artist', 'live caricature artist')} gets friends posing together.</li>
      <li><strong>Milestone birthdays:</strong> {svc('live-calligraphy', 'live calligraphy')} for names and wishes written on the spot.</li>
    </ul>
    <h2>Tips for planning</h2>
    <ul>
      <li>Open the stall as guests arrive, so early guests have something to do.</li>
      <li>Pause it for the cake, then open it again.</li>
      <li>Tell us how many children and adults you expect, and whether the party is at home or at a venue.</li>
      <li>For the glitter bar, tell the artist about allergies or sensitive skin before they start.</li>
    </ul>""",
        'faqs': ['space', 'advance', 'skin', 'combine', 'cost'],
    },
    {
        'key': 'corporate', 'name': 'Corporate events',
        'title': 'Corporate Event Entertainment: Live Art Stalls | Funfolio',
        'desc': 'Live art stalls for corporate events: caricature artists, doodle art and calligraphy for office parties, family days, launches and brand events across India.',
        'h1': 'Live art stalls for corporate events',
        'lead': 'An easy ice-breaker for office parties, family days, launches and brand events.',
        'body': f"""<p>A live art stall gives colleagues and clients a reason to stop, talk and smile. Nobody has to perform or join a game: they sit for a few minutes and leave with something made for them.</p>
    <h2>Where it fits</h2>
    <ul>
      <li><strong>Office parties and annual days:</strong> a {svc('live-caricature-artist', 'live caricature artist')} for teams and colleagues.</li>
      <li><strong>Family days:</strong> {svc('live-doodle-art', 'doodle art')} and a {svc('glitter-and-gem-bar', 'glitter and gem bar')} for employees’ children.</li>
      <li><strong>Launches and brand events:</strong> {svc('live-calligraphy', 'live calligraphy')} adds a guest’s name to a keepsake.</li>
      <li><strong>Formal evenings:</strong> {svc('copper-plate-calligraphy', 'copper plate calligraphy')} for names and invitations.</li>
    </ul>
    <h2>What to tell us for a quote</h2>
    <ul>
      <li>The date, the city and the venue.</li>
      <li>The number of guests and the hours the stall should run.</li>
      <li>Entry rules at the venue, such as ID or setup times.</li>
      <li>Anything you would like included, such as a logo or an event name. We will tell you what is possible.</li>
    </ul>""",
        'faqs': ['cost', 'advance', 'space', 'travel', 'combine'],
    },
    {
        'key': 'event-planners', 'name': 'Event planners',
        'title': 'Live Art Stalls for Event & Wedding Planners | Funfolio',
        'desc': 'Event planner or wedding planner? Add live caricature, doodle, calligraphy, glitter bar or wedding painting stalls to your client’s event, anywhere in India.',
        'h1': 'Live art stalls for event planners',
        'lead': 'Planning an event for a client? We bring the live art stall, and you keep the event running.',
        'body': f"""<p>Funfolio Events works alongside event planners, wedding planners and venues. We do not plan the whole event: we supply the live art part of it, with the artists and their materials.</p>
    <h2>Stalls you can add to a plan</h2>
    <ul>
      <li>{svc('live-caricature-artist', 'Live caricature art')}</li>
      <li>{svc('live-doodle-art', 'Live doodle art')}</li>
      <li>{svc('live-calligraphy', 'Live calligraphy')} and {svc('copper-plate-calligraphy', 'copper plate calligraphy')}</li>
      <li>{svc('glitter-and-gem-bar', 'Glitter and gem bar')}</li>
      <li>{svc('live-wedding-painting', 'Live wedding painting')}</li>
    </ul>
    <h2>What we need from you</h2>
    <ul>
      <li>The event date, the city and the venue.</li>
      <li>The functions, and the hours the stall should run at each one.</li>
      <li>The expected number of guests.</li>
      <li>A contact person at the venue, and the time we can set up.</li>
    </ul>
    <p>Send one enquiry per event. If several functions need a stall, list them in the notes.</p>""",
        'faqs': ['advance', 'space', 'travel', 'combine', 'cost'],
    },
]

STEPS = [
    ('Tell us your plan', 'Pick your services, date, timing and venue in the short booking form.'),
    ('Tap Send on WhatsApp', 'The form opens WhatsApp with your details already typed in. Nothing is sent until you tap Send.'),
    ('We reply with a quote', 'Our team confirms availability and sends a quote.'),
]

e = html.escape

# Text managed in the console: hidden for a moment (at most 3 s) so visitors never see the old wording flip to the new one.
MANAGED = '''  <link rel="preconnect" href="https://sqccdyoptqvxwvvmpgqh.supabase.co" crossorigin>
  <style>.c-wait main { visibility: hidden; }</style>
  <script>document.documentElement.classList.add('c-wait'); setTimeout(function () { document.documentElement.classList.remove('c-wait'); }, 3000);</script>
  <script type="module" src="/js/page-content.js"></script>'''


def wa(text):
    from urllib.parse import quote
    return f'https://wa.me/{WA}?text={quote(text)}'


def footer(current=''):
    # js/site-content.js rebuilds this list when categories are changed in the console
    links = '\n'.join(
        f'          <li><a href="/services/{s["slug"]}"{" aria-current=\"page\"" if s["slug"] == current else ""}>{e(s["name"])}</a></li>'
        for s in SERVICES)
    events = '\n'.join(
        f'          <li><a href="/events/{p["key"]}"{" aria-current=\"page\"" if p["key"] == current else ""}>For {e(p["name"].lower())}</a></li>'
        for p in EVENT_PAGES)
    return f'''  <footer class="pg-foot">
    <div class="pg-foot__in">
      <div>
        <p class="pg-foot__h" data-c="footer.services">Services</p>
        <ul data-service-links>
{links}
        </ul>
      </div>
      <div>
        <p class="pg-foot__h" data-c="footer.hello">Say hello</p>
        <ul>
          <li><a href="https://wa.me/{WA}" target="_blank" rel="noopener">WhatsApp · {WA_DISPLAY}</a></li>
          <li><a href="tel:+{WA}">Call · {WA_DISPLAY}</a></li>
          <li><a href="/#book">Booking form</a></li>
        </ul>
      </div>
      <div>
        <p class="pg-foot__h" data-c="footer.where">Where</p>
        <p data-c="footer.where_text" data-c-mode="rich">Live art stalls at weddings, birthdays, corporate events and kids' parties, anywhere in India.</p>
        <ul>
{events}
        </ul>
      </div>
    </div>
    <p class="pg-foot__base"><span data-c="footer.copy">© 2026 Funfolio Events</span> · <a href="/">Home</a> · <a href="/privacy">Privacy</a> · <a href="/terms">Booking terms</a></p>
  </footer>'''


def head(title, desc, url, extra_ld, body_attrs, robots='index, follow, max-image-preview:large'):
    return f'''<!DOCTYPE html>
<html lang="en-IN">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title data-c="page.title">{e(title)}</title>
  <meta name="description" data-c="page.desc" data-c-attr="content" content="{e(desc)}">
  <meta name="robots" content="{robots}">
  <meta name="theme-color" content="#5813F8">
  <link rel="canonical" href="{url}">
  <link rel="icon" href="/assets/logo.svg" type="image/svg+xml">
  <link rel="apple-touch-icon" href="/assets/logo.png">
  <meta property="og:type" content="website">
  <meta property="og:site_name" content="Funfolio Events">
  <meta property="og:locale" content="en_IN">
  <meta property="og:url" content="{url}">
  <meta property="og:title" content="{e(title)}">
  <meta property="og:description" content="{e(desc)}">
  <meta property="og:image" content="{SITE}/assets/og-image.png">
  <meta property="og:image:width" content="1200">
  <meta property="og:image:height" content="630">
  <meta property="og:image:alt" content="Funfolio Events logo on a purple background">
  <meta name="twitter:card" content="summary_large_image">
  <meta name="twitter:title" content="{e(title)}">
  <meta name="twitter:description" content="{e(desc)}">
  <meta name="twitter:image" content="{SITE}/assets/og-image.png">
  <link rel="preload" href="/assets/fonts/dm-sans-latin-wght.woff2" as="font" type="font/woff2" crossorigin>
  <link rel="stylesheet" href="/css/page.css">
  <script type="module" src="/js/analytics.js"></script>
{MANAGED}
  <script type="application/ld+json">
{json.dumps(extra_ld, indent=2, ensure_ascii=False)}
  </script>
</head>
<body {body_attrs}>
  <a class="skip" href="#main">Skip to content</a>
  <header class="pg-head">
    <a class="pg-logo" href="/"><img src="/assets/logo.svg" alt="" width="40" height="40">Funfolio</a>
    <a class="btn btn--primary" href="/#book">Book your event</a>
  </header>'''


def service_page(s):
    url = f'{SITE}/services/{s["slug"]}'
    faqs = [FAQ[k] for k in s['faqs']]
    ld = {
        '@context': 'https://schema.org',
        '@graph': [
            {
                '@type': 'Service',
                '@id': f'{url}#service',
                'name': s['name'],
                'serviceType': s['name'],
                'description': s['lead'],
                'url': url,
                'areaServed': {'@type': 'Country', 'name': 'India'},
                'provider': {'@id': f'{SITE}/#business'},
            },
            {
                '@type': 'BreadcrumbList',
                'itemListElement': [
                    {'@type': 'ListItem', 'position': 1, 'name': 'Home', 'item': f'{SITE}/'},
                    {'@type': 'ListItem', 'position': 2, 'name': 'Services', 'item': f'{SITE}/#services'},
                    {'@type': 'ListItem', 'position': 3, 'name': s['name'], 'item': url},
                ],
            },
            {
                '@type': 'FAQPage',
                'mainEntity': [
                    {'@type': 'Question', 'name': q, 'acceptedAnswer': {'@type': 'Answer', 'text': a}}
                    for q, a in faqs
                ],
            },
        ],
    }
    body = '\n'.join(f'      <p>{e(p)}</p>' for p in s['body'])
    low = f'<span data-svc-name="lower">{e(s["name"].lower())}</span>'
    events = '\n'.join(f'      <li>{e(x)}</li>' for x in EVENTS)
    steps = '\n'.join(f'      <li><strong><span data-c="how.{i}.h">{e(t)}</span>.</strong> <span data-c="how.{i}.p" data-c-mode="rich">{e(d)}</span></li>' for i, (t, d) in enumerate(STEPS, 1))
    faq_html = '\n'.join(f'      <div data-faq-id="{k}"><h3>{e(q)}</h3>\n      <div><p>{e(a)}</p></div></div>' for k, (q, a) in zip(s['faqs'], faqs))
    others = '\n'.join(f'      <li><a href="/services/{o["slug"]}">{e(o["name"])}</a></li>' for o in SERVICES if o is not s)
    generic = not s['key']  # services/details.html: noindex until js/page-content.js has filled it in
    attrs = f'data-service="{s["key"]}" data-page="services/{s["key"]}"'
    robots = 'noindex' if generic else 'index, follow, max-image-preview:large'
    msg = f"Hi Funfolio team! 👋 I'd like to know more about {s['name']} for my event."
    return f'''{head(s['title'], s['desc'], url, ld, attrs, robots)}
  <main id="main">
    <ol class="crumbs">
      <li><a href="/">Home</a></li>
      <li><a href="/#services">Services</a></li>
      <li aria-current="page" data-svc-name>{e(s['name'])}</li>
    </ol>
    <h1 data-c="page.h1">{e(s['h1'])}</h1>
    <p class="lead" data-c="page.lead" data-c-mode="rich">{e(s['lead'])}</p>
    <div class="cta">
      <a class="btn btn--primary" href="/?service={s['key']}#book"><span>Book <span data-svc-name>{e(s['name'])}</span></span></a>
      <a class="btn btn--lime" data-ask href="{e(wa(msg))}" target="_blank" rel="noopener">Ask on WhatsApp<span class="visually-hidden"> (opens in a new tab)</span></a>
    </div>

    <h2 data-c="page.body_title">What happens at the stall</h2>
    <div data-c="page.body" data-c-mode="blocks">
{body}
    </div>
    <p><a href="/#gallery">See photos from our events</a></p>

    <h2 data-c="page.events_title">Great for</h2>
    <ul class="chips" data-c="page.events" data-c-mode="list">
{events}
    </ul>
    <p>We bring live art stalls to events anywhere in India. You can also combine {low} with any of our other services at the same event.</p>

    <section class="card card--lime" aria-labelledby="how">
      <h2 id="how">How booking works</h2>
      <ol>
{steps}
      </ol>
      <p class="muted" data-c="page.how_note" data-c-mode="rich">The booking form only opens a WhatsApp chat with your details filled in. Nothing is sent until you tap Send in WhatsApp.</p>
      <a class="btn btn--primary" href="/?service={s['key']}#book">Open the booking form</a>
    </section>

    <section class="faq" aria-labelledby="faq">
      <h2 id="faq">Questions about {low}</h2>
{faq_html}
    </section>

    <h2>More live art for your event</h2>
    <ul class="more" data-service-links="others">
{others}
    </ul>
  </main>
{footer(s['slug'])}
</body>
</html>
'''


def event_page(p):
    url = f'{SITE}/events/{p["key"]}'
    faqs = [FAQ[k] for k in p['faqs']]
    ld = {
        '@context': 'https://schema.org',
        '@graph': [
            {'@type': 'WebPage', '@id': url, 'url': url, 'name': p['h1'], 'description': p['desc'],
             'isPartOf': {'@id': f'{SITE}/#website'}, 'about': {'@id': f'{SITE}/#business'}},
            {'@type': 'BreadcrumbList', 'itemListElement': [
                {'@type': 'ListItem', 'position': 1, 'name': 'Home', 'item': f'{SITE}/'},
                {'@type': 'ListItem', 'position': 2, 'name': p['name'], 'item': url}]},
            {'@type': 'FAQPage', 'mainEntity': [
                {'@type': 'Question', 'name': q, 'acceptedAnswer': {'@type': 'Answer', 'text': a}} for q, a in faqs]},
        ],
    }
    faq_html = '\n'.join(f'      <div data-faq-id="{k}"><h3>{e(q)}</h3>\n      <div><p>{e(a)}</p></div></div>' for k, (q, a) in zip(p['faqs'], faqs))
    links = '\n'.join(f'      <li><a href="/services/{o["slug"]}">{e(o["name"])}</a></li>' for o in SERVICES)
    msg = f"Hi Funfolio team! 👋 I'd like to know more about your live art stalls ({p['name'].lower()})."
    return f'''{head(p['title'], p['desc'], url, ld, f'data-page="events/{p["key"]}"')}
  <main id="main">
    <ol class="crumbs">
      <li><a href="/">Home</a></li>
      <li aria-current="page">{e(p['name'])}</li>
    </ol>
    <h1 data-c="page.h1">{e(p['h1'])}</h1>
    <p class="lead" data-c="page.lead" data-c-mode="rich">{e(p['lead'])}</p>
    <div class="cta">
      <a class="btn btn--primary" href="/#book">Open the booking form</a>
      <a class="btn btn--lime" href="{e(wa(msg))}" target="_blank" rel="noopener">Ask on WhatsApp<span class="visually-hidden"> (opens in a new tab)</span></a>
    </div>

    <div data-c="page.body" data-c-mode="blocks">
    {p['body']}
    </div>
    <p><a href="/#gallery">See photos from our events</a></p>

    <section class="faq" aria-labelledby="faq">
      <h2 id="faq">Common questions</h2>
{faq_html}
    </section>

    <h2>Our live art stalls</h2>
    <ul class="more" data-service-links="others">
{links}
    </ul>
  </main>
{footer(p['key'])}
</body>
</html>
'''


# Booking terms. Only general, true statements. Anything the business must decide is a TODO comment,
# and the page tells visitors that those details are confirmed in their quote.
TERMS_BODY = '''    <p class="muted" data-c="page.updated">Last updated: 25 December 2026</p>
    <div data-c="page.body" data-c-mode="blocks">
    <p>These terms explain how booking a live art stall with Funfolio Events works. The quote we send you for your event is the final word on price, timings and payment for that event.</p>

    <h2>1. Enquiries are not bookings</h2>
    <p>Filling in the booking form opens a WhatsApp chat with your details typed in. Nothing is sent until you tap Send. Sending an enquiry does not reserve a date. Your booking is confirmed only when our team confirms it to you in writing, for example on WhatsApp.</p>

    <h2>2. Quotes</h2>
    <p>Every event is quoted individually. The price depends on the service, how long the stall runs, how many artists you need and where the event is. Your quote lists what is included.</p>
    <!-- TODO client: say how long a quote stays valid, if you want to. -->

    <h2>3. Payment</h2>
    <p>The advance amount, when the balance is due and the ways you can pay are stated in your quote.</p>
    <!-- TODO client: add your standard advance (e.g. a percentage) and accepted payment methods once decided. -->

    <h2>4. Changes and cancellations</h2>
    <p>If your date, timing, venue or guest count changes, tell us as early as you can and we will do our best to adjust. Cancellation and refund terms for your event are stated in your quote.</p>
    <!-- TODO client: add your cancellation and refund policy here once decided. Do not publish numbers until confirmed. -->

    <h2>5. At the venue</h2>
    <ul>
      <li>A small table area with good light and access to a power point is usually all we need. We confirm the exact setup for your venue before the event.</li>
      <li>Please share the correct venue address and a contact person for the day.</li>
      <li>The stall runs for the hours agreed in your quote. Extra time on the day depends on artist availability and may be charged.</li>
    </ul>
    <!-- TODO client: confirm the line about extra time before going live. -->

    <h2>6. Travel</h2>
    <p>We take live art stalls to events across India. Travel and stay for events outside the artist's city are discussed and included in your quote.</p>

    <h2>7. Glitter and gem bar</h2>
    <p>Skin comfort matters to us. We share the exact materials we use when we reply to your enquiry. Please tell the artist about any allergies or sensitive skin before they start.</p>

    <h2>8. Photos of the artwork</h2>
    <p>We may photograph the artwork made at your event for our portfolio. If you prefer that we do not share photos from your event, tell us and we will not.</p>
    <!-- TODO client: confirm this matches how you use event photos. -->

    <h2>9. Reviews</h2>
    <p>After an event we may send you a private link to rate us. Your words are shown on this website only if you allow it. See our <a href="/privacy">privacy page</a>.</p>

    <h2>10. Questions</h2>
    <p>Message us on WhatsApp at <a href="https://wa.me/918860136503">+91 88601 36503</a>.</p>
    <!-- TODO client: add the business email and registered address when available. -->
    </div>'''


def terms_page():
    url = f'{SITE}/terms'
    ld = {
        '@context': 'https://schema.org',
        '@type': 'WebPage',
        'name': 'Booking terms – Funfolio Events',
        'url': url,
        'isPartOf': {'@id': f'{SITE}/#website'},
    }
    return f'''{head('Booking Terms – Funfolio Events', 'How booking a live art stall with Funfolio Events works: enquiries, quotes, payment, changes, venue setup and travel.', url, ld, 'data-page="terms"')}
  <main id="main">
    <ol class="crumbs">
      <li><a href="/">Home</a></li>
      <li aria-current="page">Booking terms</li>
    </ol>
    <h1 data-c="page.h1">Booking terms</h1>
{TERMS_BODY}
  </main>
{footer()}
</body>
</html>
'''


def main():
    OUT.mkdir(exist_ok=True)
    for s in SERVICES:
        (OUT / f'{s["slug"]}.html').write_text(service_page(s), encoding='utf-8', newline='\n')
        print('wrote', f'services/{s["slug"]}.html')
    # one shared page for categories added in the console; empty key and neutral wording, filled in by js/page-content.js
    blank = {'key': '', 'slug': 'details', 'name': 'Live art', 'title': 'Live art stalls | Funfolio Events', 'desc': 'Live art stalls at events across India.',
             'h1': 'Live art', 'lead': '', 'body': [], 'faqs': ['cost', 'advance', 'space', 'travel', 'combine']}
    (OUT / 'details.html').write_text(service_page(blank), encoding='utf-8', newline='\n')
    print('wrote services/details.html')
    (ROOT / 'events').mkdir(exist_ok=True)
    for p in EVENT_PAGES:
        (ROOT / 'events' / f'{p["key"]}.html').write_text(event_page(p), encoding='utf-8', newline='\n')
        print('wrote', f'events/{p["key"]}.html')
    (ROOT / 'terms.html').write_text(terms_page(), encoding='utf-8', newline='\n')
    print('wrote terms.html')


if __name__ == '__main__':
    main()
