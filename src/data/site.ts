export const profile = {
  first: 'Shivam',
  last: 'Kumar',
  role: 'WordPress developer & customer success',
  /** One-line introduction used in the about sections and on the resume. */
  tagline:
    'A WordPress developer and Customer Success Manager who builds websites and looks after them, from the first brief to long after launch.',
  stack: 'WordPress, React, JavaScript',
  location: 'Delhi, India',
  email: 'shivaworx1@gmail.com',
  phone: '+91-8868092608',
  github: 'https://github.com/Shivatyagi01',
  linkedin: 'https://www.linkedin.com/in/shivatyagi01/',
  resume: '/Resume.pdf',
};

export const projects = [
  { name: 'Huahin Intercontinental', type: 'Design & Development', tech: 'WordPress', url: 'https://huahin.intercontinental.com/', img: '/img/works/huahin.jpg' },
  { name: 'Jellyfish Technologies', type: 'Design & Development', tech: 'WordPress', url: 'https://www.jellyfishtechnologies.com/', img: '/img/works/JFT.webp' },
  { name: 'Kevitits', type: 'Design', tech: 'Laravel', url: 'https://www.kevitits.com/', img: '/img/works/kevitits.webp' },
  { name: 'Sara Designs', type: 'Website Development', tech: 'WordPress', url: 'https://saradesigns.in/', img: '/img/works/saradesigns.webp' },
  { name: 'Tortex Cases', type: 'Website Development', tech: 'WordPress + WooCommerce', url: 'https://tortexcases.com/', img: '/img/works/tortexcases.webp' },
  { name: 'Apura Cloud', type: 'Website Development', tech: 'WordPress', url: 'https://apura.cloud/', img: '/img/works/apura.webp' },
  { name: 'Dzyn 360', type: 'Theme Development', tech: 'WordPress', url: 'https://www.dzyn360.com/', img: '/img/works/dzyn360.webp' },
  { name: 'Fabric Social', type: 'Website Design', tech: 'WordPress', url: 'https://www.fabricsocial.co/', img: '/img/works/fabricsocial.webp' },
  { name: 'The Holiday Islands', type: 'Website Development', tech: 'WordPress', url: 'https://theholidayisland.com/', img: '/img/works/theholidayisland.webp' },
];

/** The job you hold now: shown as its own card in the about sections and at the top of the resume. */
export const currentRole = {
  titles: ['Customer Success Manager', 'Frontend Engineer', 'QA Manager'],
  company: 'Seahawk Media Pvt. Ltd.',
  since: 'Jul 2024',
  line: 'Looking after clients and their success — without ever putting the code down.',
};

/** Headline numbers. value is what counts up; suffix is shown after it. */
export const stats = [
  { value: 5, suffix: '+', label: 'Years of experience' },
  { value: 100, suffix: '+', label: 'Projects handled' },
  { value: 50, suffix: '+', label: 'Happy clients' },
  { value: 50, suffix: '+', label: 'Tickets resolved' },
];

export const experience = [
  { company: 'Seahawk Media Pvt. Ltd.', role: 'Customer Success Manager, Frontend Engineer & QA Manager', years: '2024 — Now' },
  { company: 'Jellyfish Technologies', role: 'WordPress Developer', years: '2023 — 2024' },
  { company: 'Delicious Web Pvt Ltd.', role: 'UX/UI Designer', years: '2022 — 2023' },
  { company: 'Tricornio Tech', role: 'Web Designer', years: '2021 — 2022' },
];

export const tech = ['WordPress', 'React', 'JavaScript', 'HTML', 'CSS', 'Tailwind CSS', 'Bootstrap', 'Shopify', 'WooCommerce', 'GitHub', 'MongoDB', 'MySQL'];

export const services = [
  { title: 'WordPress development', body: 'Custom WordPress sites built to your needs, from bespoke themes to the functionality behind them.' },
  { title: 'Website design', body: 'Websites designed around your brand, tailored to your business so you stand out online.' },
  { title: 'Graphic design', body: 'Logos, banners and visuals that carry your brand and say a lot at a glance.' },
  { title: 'Custom web development', body: 'From design through to functionality, personal solutions built to match exactly what you need.' },
];

export const faqs = [
  {
    q: 'How long does a website project usually take?',
    a: 'It depends on how complex the site is, but on average 1–3 weeks from the first consultation to launch.',
  },
  {
    q: 'Which platforms and technologies do you use?',
    a: 'Platforms like WordPress, Joomla and Shopify, and technologies such as React, HTML5, CSS3 and JavaScript, to build dynamic, functional websites.',
  },
  {
    q: 'Can you help with domain registration and hosting?',
    a: "Yes. I can guide you through registering a domain and offer hosting solutions so your site is live and reachable.",
  },
  {
    q: 'How do you make sure the site works on mobile?',
    a: 'I follow responsive design best practices so your site works on every device: phones, tablets and desktops.',
  },
  {
    q: 'How do we get started?',
    a: "Reach out by email or phone to talk through your project's requirements and goals. I'll then set up a consultation to get things moving.",
  },
];

export const process = [
  { title: 'Planning', body: 'Understand the goals, the audience and the brand. Research, then wireframe the structure.' },
  { title: 'Design', body: 'Mockups and prototypes from the wireframes, with references to pin down what the client really wants.' },
  { title: 'Development', body: 'Build it with the right technology and bring the content in.' },
  { title: 'Test and launch', body: 'Check function, responsiveness and browser support thoroughly, then ship it live.' },
];

/**
 * Awards shown on the medal wall in the 3D room (/v3). Each entry hangs one medal.
 * medal: 'gold' | 'silver' | 'bronze'. Add a year to an entry if you want it shown.
 */
export const awards: { medal: 'gold' | 'silver' | 'bronze'; event: string; level: string; year?: string }[] = [
  { medal: 'gold', event: 'Long jump', level: 'National level' },
];
