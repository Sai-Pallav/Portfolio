export const personal = {
  name:         'Sai Pallav',
  firstName:    'Sai',
  role:         'Full-Stack Developer & CSE Student',
  tagline:      'I build high-performance distributed systems and responsive web applications.',
  bio:          `I'm a third-year Computer Science & Engineering student at BITS Pilani, Hyderabad Campus, specializing in full-stack web development, language-agnostic applications, and distributed architectures. I've designed and shipped production applications used by 300+ campus users and actively contribute to open-source systems. Currently seeking full-stack or backend engineering summer internships.`,
  university:   'BITS Pilani, Hyderabad Campus',
  year:         '3rd Year',
  cgpa:         '9.1',             // Show high CGPA
  location:     'Hyderabad, India',
  availability: 'Open to Internships · June 2026',
  availableNow: true,              // Controls the green pulse badge
  email:        '',
  resume:       '/resume.pdf',     // Will resolve to public/resume.pdf
  socials: {
    github:    'https://github.com/Sai-Pallav',
    linkedin:  'https://www.linkedin.com/in/kota-sai-pallav',
    twitter:   'https://twitter.com/sai_pallav',
    leetcode:  'https://leetcode.com/sai_pallav',
    gfg:       'https://auth.geeksforgeeks.org/user/saipallav', // GeeksforGeeks profile
    instagram: 'https://instagram.com/sai_pallav',
    devto:     'https://dev.to/sai_pallav',
  },
}

// Every email control reads this. While no address is set, they stay hidden instead of copying nothing.
export const contactEmail = personal.email?.trim() || null
