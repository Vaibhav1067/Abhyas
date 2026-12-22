import type { prepItems } from '../schema';

type Track = (typeof prepItems.$inferInsert)['track'];

/** Placement prep checklists: track → section → topics. Seeded once; the user edits freely. */
const TRACKS: [Track, [section: string, titles: string[]][]][] = [
  [
    'aptitude',
    [
      [
        'Quant',
        [
          'Number system',
          'Percentages',
          'Profit and loss',
          'Ratio and proportion',
          'Simple and compound interest',
          'Time and work',
          'Time, speed and distance',
          'Permutations and combinations',
          'Probability',
          'Averages and mixtures',
        ],
      ],
      [
        'Logical',
        [
          'Blood relations',
          'Seating arrangement',
          'Syllogisms',
          'Coding-decoding',
          'Number and letter series',
          'Direction sense',
        ],
      ],
      ['Verbal', ['Reading comprehension', 'Sentence correction', 'Para jumbles', 'Vocabulary']],
    ],
  ],
  [
    'sql',
    [
      [
        'Basics',
        [
          'SELECT, WHERE, ORDER BY',
          'GROUP BY and HAVING',
          'Aggregates (COUNT, SUM, AVG)',
          'NULL handling',
          'CASE WHEN',
        ],
      ],
      ['Joins', ['INNER and OUTER joins', 'Self join', 'Cross join']],
      [
        'Advanced',
        [
          'Subqueries',
          'Correlated subqueries',
          'CTEs (WITH)',
          'Window functions: ROW_NUMBER, RANK',
          'LEAD and LAG',
          'Indexes',
        ],
      ],
    ],
  ],
  [
    'core_cs',
    [
      [
        'Operating systems',
        [
          'Processes and threads',
          'CPU scheduling',
          'Synchronisation: mutex, semaphore',
          'Deadlocks',
          'Memory, paging and virtual memory',
        ],
      ],
      [
        'DBMS',
        [
          'ER model and keys',
          'Normalisation (1NF–BCNF)',
          'Transactions and ACID',
          'Indexing and B-trees',
          'Concurrency control',
        ],
      ],
      [
        'Computer networks',
        [
          'OSI and TCP/IP models',
          'TCP vs UDP',
          'HTTP and HTTPS',
          'DNS',
          'IP addressing and subnetting',
        ],
      ],
      ['OOP', ['Four pillars of OOP', 'SOLID principles', 'Common design patterns']],
    ],
  ],
  [
    'java',
    [
      [
        'Basics',
        ['JVM, JRE and JDK', 'Strings and immutability', 'equals and hashCode', 'static and final'],
      ],
      ['OOP', ['Classes, interfaces, abstract classes', 'Overloading vs overriding']],
      [
        'Collections',
        [
          'ArrayList vs LinkedList',
          'HashMap internals',
          'HashSet and TreeMap',
          'PriorityQueue and Deque',
          'Comparable vs Comparator',
        ],
      ],
      ['Exceptions', ['Checked vs unchecked', 'try-with-resources']],
      ['Modern Java', ['Generics', 'Lambdas and streams', 'Optional']],
      ['Concurrency', ['Threads and Runnable', 'synchronized and volatile', 'Executors']],
      ['Memory', ['Stack vs heap', 'Garbage collection']],
    ],
  ],
];

export const prepSeeds: (typeof prepItems.$inferInsert)[] = TRACKS.flatMap(([track, sections]) =>
  sections
    .flatMap(([section, titles]) => titles.map((title) => ({ section, title })))
    .map(({ section, title }, i) => ({
      id: `seed-prep-${track}-${i}`,
      track,
      section,
      title,
      sortOrder: i,
    })),
);
