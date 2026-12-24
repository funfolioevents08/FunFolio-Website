// demo-seed.js – sample data for DEMO MODE only (never shown on the public site).
// Every name says "Demo" so it can never be mistaken for a real customer. No clients or testimonials are seeded.

export function demoSeed(uid) {
  const day = (offset) => { const d = new Date(); d.setDate(d.getDate() + offset); return d.toISOString().slice(0, 10); };
  const ago = (days) => new Date(Date.now() - days * 864e5).toISOString();
  const L = (o) => ({ id: uid(), source: 'website', status: 'new', services: [], timing: '', venue: '', state: '', guests: null, notes: '',
    phone: '', quoted_amount: null, final_amount: null, lost_reason: '', internal_notes: '', calendar_event_id: null, ...o, updated_at: o.created_at });

  const leads = [
    L({ name: 'Demo customer 1', phone: '+91 90000 00001', services: ['caricature', 'glitter'], event_date: day(12), timing: '7 PM – 11 PM', venue: 'Demo venue, Sector 18', state: 'Uttar Pradesh', guests: 250, created_at: ago(0) }),
    L({ name: 'Demo customer 2', phone: '+91 90000 00002', services: ['calligraphy'], event_date: day(20), timing: '6 PM – 10 PM', venue: 'Demo banquet hall', state: 'Delhi', guests: 150, status: 'contacted', created_at: ago(1) }),
    L({ name: 'Demo customer 3', phone: '+91 90000 00003', services: ['painting'], event_date: day(34), timing: 'Pheras, 9 PM onward', venue: 'Demo farmhouse', state: 'Haryana', guests: 400, status: 'quoted', quoted_amount: 40000, created_at: ago(3) }),
    L({ name: 'Demo customer 4', phone: '+91 90000 00004', services: ['doodle', 'caricature'], event_date: day(6), timing: '1 PM – 5 PM', venue: 'Demo office, Cyber City', state: 'Haryana', guests: 120, status: 'won', quoted_amount: 30000, final_amount: 28000, source: 'referral', created_at: ago(9) }),
    L({ name: 'Demo customer 5', phone: '+91 90000 00005', services: ['copperplate'], event_date: day(-8), timing: '5 PM – 9 PM', venue: 'Demo hotel', state: 'Rajasthan', guests: 200, status: 'won', quoted_amount: 22000, final_amount: 22000, source: 'instagram', created_at: ago(25) }),
    L({ name: 'Demo customer 6', phone: '+91 90000 00006', services: ['glitter'], event_date: day(15), timing: '4 PM – 8 PM', venue: 'Demo school', state: 'Delhi', guests: 80, status: 'lost', quoted_amount: 12000, lost_reason: 'Budget', created_at: ago(14) }),
  ];
  const won1 = leads[3], won2 = leads[4];
  const A = (o) => ({ id: uid(), created_at: ago(60), phone: '', city: '', skills: [], default_fee: null, active: true, notes: '', ...o });
  const artists = [
    A({ name: 'Demo artist 1', phone: '+91 90000 10001', city: 'Delhi', skills: ['caricature', 'doodle'], default_fee: 3000 }),
    A({ name: 'Demo artist 2', phone: '+91 90000 10002', city: 'Noida', skills: ['calligraphy', 'copperplate'], default_fee: 3500 }),
    A({ name: 'Demo artist 3', phone: '+91 90000 10003', city: 'Gurugram', skills: ['glitter'], default_fee: 2500 }),
  ];
  const assignments = [
    { id: uid(), created_at: ago(20), lead_id: won2.id, artist_id: artists[1].id, service: 'copperplate', fee: 3500, paid: true, paid_on: day(-7), note: '' },
    { id: uid(), created_at: ago(8), lead_id: won1.id, artist_id: artists[0].id, service: 'caricature', fee: 3000, paid: false, paid_on: null, note: '' },
    { id: uid(), created_at: ago(8), lead_id: won1.id, artist_id: artists[2].id, service: 'doodle', fee: 2500, paid: false, paid_on: null, note: 'Backup artist' },
  ];
  return {
    leads,
    artists,
    assignments,
    payments: [
      { id: uid(), created_at: ago(8), lead_id: won1.id, amount: 10000, paid_on: day(-8), method: 'upi', note: 'Advance' },
      { id: uid(), created_at: ago(24), lead_id: won2.id, amount: 10000, paid_on: day(-24), method: 'bank', note: 'Advance' },
      { id: uid(), created_at: ago(7), lead_id: won2.id, amount: 12000, paid_on: day(-7), method: 'upi', note: 'Balance' },
    ],
    expenses: [
      { id: uid(), created_at: ago(7), lead_id: won2.id, amount: 1200, spent_on: day(-8), category: 'materials', note: 'Ink and paper' },
      { id: uid(), created_at: ago(7), lead_id: won2.id, amount: 1800, spent_on: day(-8), category: 'travel', note: 'Cab' },
    ],
    price_list: [],
    gallery_photos: [],
    clients: [],
    testimonials: [],
    settings: {},
  };
}
