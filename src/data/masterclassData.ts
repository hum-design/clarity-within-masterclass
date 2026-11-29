export const MASTERCLASS_CONFIG = {
  brandName: 'The Divine Direction™',
  brandTagline: 'Living in Purpose',
  hostName: 'Humaira',
  hostEmail: 'humaira.b.co@gmail.com',
  whatsappNumber: '',
  communityLink: 'https://chat.whatsapp.com/EoIl7h1POya3osShQpK0Jh',
  scheduleNote: 'Get details on WhatsApp',
} as const;

const ASSET_BASE = `${import.meta.env.BASE_URL}assets/aistudio`;

export const ASSETS = {
  logo: `${ASSET_BASE}/logo_76023b13.png`,
  hostPortrait: `${ASSET_BASE}/humaira_3e12ec9e.jpg`,
  video: `${ASSET_BASE}/gist_31796896.mp4`,
  videoPoster: `${ASSET_BASE}/poster_ead4dde4.jpg`,
  ogImage: `${ASSET_BASE}/og-image_b1775b0a.jpg`,
} as const;

// Synchronized verbatim with firebase-blueprint.json & firestore.rules
export const REGISTRATION_LIMITS = {
  nameMinLength: 2,
  nameMaxLength: 100,
  namePattern: /^[^<>\r\n\t]{2,100}$/,
  whatsappMinLength: 10,
  whatsappMaxLength: 20,
  whatsappPattern: /^\+?[0-9]{10,18}$/,
  emailMinLength: 5,
  emailMaxLength: 160,
  emailPattern: /^[^\s@]+@[^\s@]+\.[^\s@]+$/,
  focusMaxLength: 80,
} as const;

export const FOCUS_OPTIONS = [
  'Following through on my goals',
  'Overthinking decisions',
  'Understanding my priorities',
  'Goals I keep postponing',
  'Starting the new year with awareness',
  'Something else',
] as const;

export const GIFTS = [
  {
    title: 'Life Wheel',
    desc: 'See at a glance which areas of your life need attention first.',
  },
  {
    title: 'Know Yourself questions',
    desc: 'Four honest reflection questions to find what truly matters to you.',
  },
  {
    title: 'Spot Your Loop + STOP card',
    desc: 'Trace the pattern you keep repeating, then pause it in 4 steps.',
  },
  {
    title: '3-Day Starter',
    desc: 'Three tiny daily steps: notice, understand, act.',
  },
] as const;

export interface TestimonialItem {
  p: string;
  q: string;
  n: string;
}

export const TESTIMONIALS: TestimonialItem[] = [
  {
    p: 'Wanting it explained simply',
    q: 'The way you explained everything was so simple, clear and powerful. Every word truly resonated with me.',
    n: 'Akshara',
  },
  {
    p: 'Struggling with emotions',
    q: 'Aapne sirf mujhe techniques nahi sikhayi, balki mujhe khud ko samjhne, apne emotions ko handle karne aur apne andar changes laane mein help ki.',
    n: 'Tarannum',
  },
  {
    p: 'Knowing it, but not living it',
    q: 'I have been following the concept of identity shift ever since I read Atomic Habits, and today it felt like a beautiful reminder once again.',
    n: 'Sunipa M.',
  },
  {
    p: 'Too many thoughts, no clarity',
    q: 'It is really eye opening session, lots of insight, realization and self observation done today.',
    n: 'Dulare S.',
  },
  {
    p: 'Always busy, never fulfilled',
    q: "I have always been an action-taker and serious about my goals, yet I was never truly happy. Today's session pointed out exactly what my mind needed the most.",
    n: 'Dr. Farnaz A.',
  },
  {
    p: 'Feeling completely lost',
    q: "At that moment, I was feeling completely lost. My challenges haven't disappeared, but my mindset has changed. I now know what I need to do, and it's time to take action.",
    n: 'Coaching client',
  },
  {
    p: 'Seeing yourself differently',
    q: "The realizations hit like a brick. It feels like how stupid, but at least I'm aware now and I don't see myself the same way.",
    n: '21-Day Challenge participant',
  },
  {
    p: 'When you keep overthinking',
    q: 'The concept of Old Story vs New Story was especially impactful for me. It made me realize how the stories we tell ourselves shape our identity and actions.',
    n: 'Adnan K.',
  },
  {
    p: 'Feeling stuck in old patterns',
    q: 'We are not prisoners of our past. We are not limited by our current habits.',
    n: 'Nitish P.',
  },
  {
    p: 'Career confusion',
    q: 'Your guidance gave me career clarity and helped me understand what to do and what not to do.',
    n: 'Dipen',
  },
  {
    p: 'Not knowing who you really are',
    q: 'You have given me an idea. A new insight to see who am I and now my true self.',
    n: 'Karn R.',
  },
  {
    p: 'Postponing your goals',
    q: 'Mam write down krne k bad pata chla ki itni chiz achive kr li h, thankyou so much for the session.',
    n: 'Prajjwal',
  },
];

export const STORY_VIDEOS = [
  'lcZFNID4oxQ',
  'kbfcu2UNFf0',
  '6sKzUm9o8lE',
  '0xICP3bpTy4',
  'ZU1M1LpjlE8',
  '90Ue5wnaUCk',
  'D6cISDMlY9U',
  '-puTh6IKg4k',
  'h96EJnYPtGI',
  'nSHXxD0i7hA',
  'j7NvrSaQ5Ok',
  'pbkhmbyYn2s',
] as const;

export interface FaqEntry {
  q: string;
  a: string;
  open?: boolean;
}

export const FAQ_ITEMS: FaqEntry[] = [
  {
    q: 'Is this only for women?',
    a: 'Yes. Clarity Within is an exclusive, women-only space, so every woman can reflect openly, without judgement and without worrying what others will think.',
    open: true,
  },
  {
    q: 'Is it really free?',
    a: 'Yes. The masterclass is free to attend. There is no payment and no card needed to register.',
  },
  {
    q: 'Where do I join, and what do I need?',
    a: 'It is live online. Joining details are shared after you register. A phone or laptop, a quiet spot, and a notebook are enough.',
  },
  {
    q: 'Will I have to speak or share personal things?',
    a: 'No. You can simply listen, reflect and take notes. Nobody will ask you to share private experiences in public.',
  },
  {
    q: 'What is the 1:1 conversation after I register?',
    a: 'After you register, you may be invited to a short one-to-one conversation. It is a chance to talk about where you are and to hear how Humaira works with people, in case further support suits you. It is optional and there is no pressure to continue.',
  },
  {
    q: 'Is this a webinar to sell me something?',
    a: 'No. It is a live guided masterclass focused on awareness. The only follow-up is the optional 1:1 conversation.',
  },
  {
    q: "Can't make it live?",
    a: 'Register anyway and tell the team on WhatsApp. They will let you know what is possible.',
  },
  {
    q: 'Is this therapy?',
    a: 'No. It is a coaching and personal-development masterclass and does not replace psychological or medical treatment.',
  },
];

export interface RecentSignupEntry {
  name: string;
  city: string;
  action: string;
}

export const RECENT_SIGNUPS_POOL: RecentSignupEntry[] = [
  { name: 'Priya S.', city: 'Bengaluru', action: 'reserved her free seat' },
  { name: 'Ananya M.', city: 'Mumbai', action: 'joined the masterclass' },
  { name: 'Fatima R.', city: 'Hyderabad', action: 'saved her seat' },
  { name: 'Meera K.', city: 'Pune', action: 'reserved her free seat' },
  { name: 'Sana A.', city: 'New Delhi', action: 'joined Clarity Within' },
  { name: 'Kavya N.', city: 'Chennai', action: 'saved her free seat' },
  { name: 'Nadia H.', city: 'Dubai', action: 'reserved her spot' },
  { name: 'Ritu P.', city: 'Ahmedabad', action: 'joined the masterclass' },
  { name: 'Zara T.', city: 'Kolkata', action: 'saved her free seat' },
  { name: 'Neha V.', city: 'Gurugram', action: 'reserved her seat' },
  { name: 'Amina Z.', city: 'Lucknow', action: 'joined Clarity Within' },
  { name: 'Shruti D.', city: 'Jaipur', action: 'saved her free seat' },
];

export const RECENT_TIME_LABELS = [
  'just now',
  '2 mins ago',
  '5 mins ago',
  '9 mins ago',
  '14 mins ago',
  '22 mins ago',
  '35 mins ago',
] as const;
