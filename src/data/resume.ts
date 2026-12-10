/**
 * Resume content for /resume (and the PDF made from it). Profile, current role, stats and awards
 * come from site.ts so the resume and the site stay in step.
 */

export const summary =
  'With 5+ years in web development, I build responsive, production-ready WordPress and React sites, then stay on as the person clients call: running customer success, QA and support for the sites I ship. Strong in JavaScript, HTML5, CSS3, PHP and REST API integration, and at my best turning designs into fast, reliable interfaces while keeping clients informed and happy.';

export const jobs = [
  {
    role: 'Customer Success Manager · Frontend Engineer · QA Manager',
    company: 'Seahawk Media Pvt. Ltd.',
    place: 'Remote',
    dates: 'Jul 2024 – Present',
    points: [
      'Main point of contact for clients from onboarding to ongoing support, making sure their sites keep delivering after launch.',
      'Resolved 50+ client support tickets covering bugs, content changes, performance and site issues.',
      'Develop and maintain complex WordPress websites, custom functionality and third-party integrations.',
      'Lead QA: debugging, issue tracking and cross-browser testing before anything ships.',
      'Optimise sites for performance, accessibility, security and responsive behaviour.',
    ],
  },
  {
    role: 'WordPress Developer',
    company: 'Jellyfish Technologies',
    place: 'Noida',
    dates: 'Oct 2023 – Jun 2024',
    points: [
      'Developed and maintained the company website with WordPress, ACF, Elementor and custom code.',
      'Built responsive frontend components and customised WordPress functionality.',
      'Managed development on Linux servers over SSH; explored React.js and MongoDB on project work.',
    ],
  },
  {
    role: 'Frontend Developer / UI Designer',
    company: 'Delicious Web Pvt. Ltd.',
    place: 'Delhi',
    dates: 'May 2022 – Oct 2023',
    points: [
      'Built responsive WordPress websites, HTML templates and custom-designed pages.',
      'Customised themes, plugins and interfaces to match design requirements.',
      'Designed UI assets including logos, flyers and banners.',
    ],
  },
  {
    role: 'Web Designer',
    company: 'Tricornio Tech',
    place: 'Indirapuram',
    dates: 'Oct 2020 – Sep 2021',
    points: [
      'Designed and built client websites with WordPress, HTML, CSS, JavaScript, PHP and MySQL.',
      'Built several website designs for profiles showcased at the Indian Toy Fair 2021.',
      'Worked directly with clients to understand requirements and resolve website issues.',
    ],
  },
];

export const skills = [
  { group: 'Frontend', items: 'JavaScript (ES6+), React.js, HTML5, CSS3, jQuery, Tailwind CSS, Bootstrap, responsive design' },
  { group: 'WordPress', items: 'Custom themes, plugin customisation, ACF, Elementor, WooCommerce' },
  { group: 'Backend & APIs', items: 'PHP, REST API integration, MySQL, MongoDB' },
  { group: 'Client success', items: 'Client onboarding, support tickets, stakeholder communication, project management' },
  { group: 'Testing & QA', items: 'BrowserStack, cross-browser testing, debugging, QA processes, A/B testing' },
  { group: 'Performance & SEO', items: 'Google Analytics, PageSpeed, performance optimisation, SEO fundamentals' },
  { group: 'Tools', items: 'Git, GitHub, NPM, Linux, SSH, VS Code, Figma, Photoshop, Illustrator' },
  { group: 'AI', items: 'ChatGPT, Claude Code' },
];

export const selectedProjects = [
  { name: 'InterContinental Hua Hin', tech: 'WordPress, JavaScript, jQuery' },
  { name: 'Jellyfish Technologies', tech: 'WordPress' },
  { name: 'Tortex Cases', tech: 'WordPress + WooCommerce' },
  { name: 'Dzyn360', tech: 'WordPress theme' },
  { name: 'SITC Infratech', tech: 'WordPress' },
  { name: 'OAC Rugs', tech: 'WordPress' },
  { name: 'World Trans Carriers', tech: 'WordPress' },
  { name: 'Khana Khajana Australia', tech: 'WordPress' },
];

export const education = [
  { degree: 'Master of Computer Applications', school: 'Manipal University, Jaipur', years: '2023 – 2025' },
  { degree: 'Bachelor of Computer Applications', school: 'Swami Vivekanand Subharti University, Meerut', years: '2019 – 2022' },
];
