// Emergency topics: hand-picked library sections, shown with no AI and no waiting.
// The first-aid steps are MedlinePlus (U.S. National Library of Medicine) "First Aid" and
// "DO NOT" sections; water is FEMA's Ready.gov. `bun run check:emergency` confirms every
// entry still opens against a running app.
export interface EmergencyRef {
  library: string
  path: string
  /** Section title inside the article; omit for the whole article. */
  section?: string
  label: string
}

export interface EmergencyTopic {
  slug: string
  title: string
  icon: string
  /** One line that says when to use this page. */
  when: string
  refs: EmergencyRef[]
}

const medline = (id: string, label: string, section = 'First Aid'): EmergencyRef => ({
  library: 'medlineplus.gov_en_all', path: `medlineplus.gov/ency/article/${id}.htm`, section, label
})

export const EMERGENCY: EmergencyTopic[] = [
  {
    slug: 'cpr',
    title: 'Not breathing (CPR)',
    icon: 'i-lucide-heart-pulse',
    when: 'Someone does not respond and is not breathing normally.',
    refs: [
      medline('000013', 'Adults and teenagers'),
      medline('000012', 'Children, age 1 to puberty'),
      medline('000011', 'Babies under 1 year'),
      medline('000013', 'What not to do', 'DO NOT')
    ]
  },
  {
    slug: 'bleeding',
    title: 'Heavy bleeding',
    icon: 'i-lucide-droplet',
    when: 'Blood is flowing fast, spurting, or will not stop.',
    refs: [medline('000045', 'Stop the bleeding'), medline('000045', 'What not to do', 'DO NOT')]
  },
  {
    slug: 'choking',
    title: 'Choking',
    icon: 'i-lucide-wind',
    when: 'Someone cannot breathe, cough or speak because something is stuck.',
    refs: [
      medline('000049', 'Adults and children over 1 year'),
      medline('000048', 'Babies under 1 year'),
      medline('000049', 'What not to do', 'DO NOT')
    ]
  },
  {
    slug: 'burns',
    title: 'Burns',
    icon: 'i-lucide-flame',
    when: 'A burn from fire, hot liquid, steam, electricity or chemicals.',
    refs: [medline('000030', 'Treat the burn'), medline('000030', 'What not to do', 'DO NOT')]
  },
  {
    slug: 'poisoning',
    title: 'Poisoning',
    icon: 'i-lucide-skull',
    when: 'Someone swallowed, breathed in or touched something poisonous.',
    refs: [medline('007579', 'What to do'), medline('007579', 'What not to do', 'DO NOT')]
  },
  {
    slug: 'heat-cold',
    title: 'Heat and cold',
    icon: 'i-lucide-thermometer-sun',
    when: 'Overheating, or dangerously cold, wet or frostbitten.',
    refs: [
      medline('000056', 'Too hot: heat exhaustion and heat stroke'),
      medline('000056', 'Heat: what not to do', 'DO NOT'),
      medline('000038', 'Too cold: hypothermia'),
      medline('000038', 'Cold: what not to do', 'DO NOT'),
      medline('000057', 'Frostbite')
    ]
  },
  {
    slug: 'snakebite',
    title: 'Snakebite',
    icon: 'i-lucide-worm',
    when: 'Someone was bitten by a snake that may be venomous.',
    refs: [medline('000031', 'What to do'), medline('000031', 'What not to do', 'DO NOT')]
  },
  {
    slug: 'water',
    title: 'Safe water',
    icon: 'i-lucide-glass-water',
    when: 'The tap water is off or may not be safe to drink.',
    refs: [
      { library: 'ready.gov_en_all', path: 'www.ready.gov/water', section: 'Water Treatment', label: 'Make water safe: boil, bleach or distill' },
      { library: 'ready.gov_en_all', path: 'www.ready.gov/water', section: 'Determining Water Needs', label: 'How much water you need' }
    ]
  }
]
