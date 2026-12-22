import { type Difficulty, problemUrl, type Topic } from '../../domain/code';
import type { problems, problemTags, sheetItems, sheets } from '../schema';

/** Fixed ids so logs, sheets and backups always point at the same row. */
export const seedProblemId = (lcNumber: number) => `seed-lc-${lcNumber}`;
export const BLIND_75_SHEET_ID = 'seed-sheet-blind75';

type Row = [lcNumber: number, slug: string, title: string, difficulty: Difficulty, topic: Topic];

/**
 * The Blind 75: numbers, titles and difficulty only (no problem statements), grouped by the
 * list's own sections. Each problem's main topic pre-fills the log form's tags.
 */
const SECTIONS: [section: string, rows: Row[]][] = [
  [
    'Array',
    [
      [1, 'two-sum', 'Two Sum', 'easy', 'Hashing'],
      [
        121,
        'best-time-to-buy-and-sell-stock',
        'Best Time to Buy and Sell Stock',
        'easy',
        'Sliding Window',
      ],
      [217, 'contains-duplicate', 'Contains Duplicate', 'easy', 'Hashing'],
      [238, 'product-of-array-except-self', 'Product of Array Except Self', 'medium', 'Array'],
      [53, 'maximum-subarray', 'Maximum Subarray', 'medium', 'Array'],
      [152, 'maximum-product-subarray', 'Maximum Product Subarray', 'medium', 'DP 1D'],
      [
        153,
        'find-minimum-in-rotated-sorted-array',
        'Find Minimum in Rotated Sorted Array',
        'medium',
        'Binary Search',
      ],
      [
        33,
        'search-in-rotated-sorted-array',
        'Search in Rotated Sorted Array',
        'medium',
        'Binary Search',
      ],
      [15, '3sum', '3Sum', 'medium', 'Two Pointers'],
      [11, 'container-with-most-water', 'Container With Most Water', 'medium', 'Two Pointers'],
    ],
  ],
  [
    'Binary',
    [
      [371, 'sum-of-two-integers', 'Sum of Two Integers', 'medium', 'Bit Manipulation'],
      [191, 'number-of-1-bits', 'Number of 1 Bits', 'easy', 'Bit Manipulation'],
      [338, 'counting-bits', 'Counting Bits', 'easy', 'Bit Manipulation'],
      [268, 'missing-number', 'Missing Number', 'easy', 'Bit Manipulation'],
      [190, 'reverse-bits', 'Reverse Bits', 'easy', 'Bit Manipulation'],
    ],
  ],
  [
    'Dynamic programming',
    [
      [70, 'climbing-stairs', 'Climbing Stairs', 'easy', 'DP 1D'],
      [322, 'coin-change', 'Coin Change', 'medium', 'DP 1D'],
      [300, 'longest-increasing-subsequence', 'Longest Increasing Subsequence', 'medium', 'DP 1D'],
      [1143, 'longest-common-subsequence', 'Longest Common Subsequence', 'medium', 'DP 2D'],
      [139, 'word-break', 'Word Break', 'medium', 'DP 1D'],
      [377, 'combination-sum-iv', 'Combination Sum IV', 'medium', 'DP 1D'],
      [198, 'house-robber', 'House Robber', 'medium', 'DP 1D'],
      [213, 'house-robber-ii', 'House Robber II', 'medium', 'DP 1D'],
      [91, 'decode-ways', 'Decode Ways', 'medium', 'DP 1D'],
      [62, 'unique-paths', 'Unique Paths', 'medium', 'DP 2D'],
      [55, 'jump-game', 'Jump Game', 'medium', 'Greedy'],
    ],
  ],
  [
    'Graph',
    [
      [133, 'clone-graph', 'Clone Graph', 'medium', 'Graphs'],
      [207, 'course-schedule', 'Course Schedule', 'medium', 'Graphs'],
      [417, 'pacific-atlantic-water-flow', 'Pacific Atlantic Water Flow', 'medium', 'BFS/DFS'],
      [200, 'number-of-islands', 'Number of Islands', 'medium', 'BFS/DFS'],
      [128, 'longest-consecutive-sequence', 'Longest Consecutive Sequence', 'medium', 'Hashing'],
      [269, 'alien-dictionary', 'Alien Dictionary', 'hard', 'Graphs'],
      [261, 'graph-valid-tree', 'Graph Valid Tree', 'medium', 'Union-Find'],
      [
        323,
        'number-of-connected-components-in-an-undirected-graph',
        'Number of Connected Components in an Undirected Graph',
        'medium',
        'Union-Find',
      ],
    ],
  ],
  [
    'Interval',
    [
      [57, 'insert-interval', 'Insert Interval', 'medium', 'Intervals'],
      [56, 'merge-intervals', 'Merge Intervals', 'medium', 'Intervals'],
      [435, 'non-overlapping-intervals', 'Non-overlapping Intervals', 'medium', 'Intervals'],
      [252, 'meeting-rooms', 'Meeting Rooms', 'easy', 'Intervals'],
      [253, 'meeting-rooms-ii', 'Meeting Rooms II', 'medium', 'Intervals'],
    ],
  ],
  [
    'Linked list',
    [
      [206, 'reverse-linked-list', 'Reverse Linked List', 'easy', 'Linked List'],
      [141, 'linked-list-cycle', 'Linked List Cycle', 'easy', 'Linked List'],
      [21, 'merge-two-sorted-lists', 'Merge Two Sorted Lists', 'easy', 'Linked List'],
      [23, 'merge-k-sorted-lists', 'Merge k Sorted Lists', 'hard', 'Heap'],
      [
        19,
        'remove-nth-node-from-end-of-list',
        'Remove Nth Node From End of List',
        'medium',
        'Linked List',
      ],
      [143, 'reorder-list', 'Reorder List', 'medium', 'Linked List'],
    ],
  ],
  [
    'Matrix',
    [
      [73, 'set-matrix-zeroes', 'Set Matrix Zeroes', 'medium', 'Array'],
      [54, 'spiral-matrix', 'Spiral Matrix', 'medium', 'Array'],
      [48, 'rotate-image', 'Rotate Image', 'medium', 'Array'],
      [79, 'word-search', 'Word Search', 'medium', 'Backtracking'],
    ],
  ],
  [
    'String',
    [
      [
        3,
        'longest-substring-without-repeating-characters',
        'Longest Substring Without Repeating Characters',
        'medium',
        'Sliding Window',
      ],
      [
        424,
        'longest-repeating-character-replacement',
        'Longest Repeating Character Replacement',
        'medium',
        'Sliding Window',
      ],
      [76, 'minimum-window-substring', 'Minimum Window Substring', 'hard', 'Sliding Window'],
      [242, 'valid-anagram', 'Valid Anagram', 'easy', 'Hashing'],
      [49, 'group-anagrams', 'Group Anagrams', 'medium', 'Hashing'],
      [20, 'valid-parentheses', 'Valid Parentheses', 'easy', 'Stack'],
      [125, 'valid-palindrome', 'Valid Palindrome', 'easy', 'Two Pointers'],
      [5, 'longest-palindromic-substring', 'Longest Palindromic Substring', 'medium', 'DP 2D'],
      [647, 'palindromic-substrings', 'Palindromic Substrings', 'medium', 'DP 2D'],
      [271, 'encode-and-decode-strings', 'Encode and Decode Strings', 'medium', 'String'],
    ],
  ],
  [
    'Tree',
    [
      [104, 'maximum-depth-of-binary-tree', 'Maximum Depth of Binary Tree', 'easy', 'Trees'],
      [100, 'same-tree', 'Same Tree', 'easy', 'Trees'],
      [226, 'invert-binary-tree', 'Invert Binary Tree', 'easy', 'Trees'],
      [124, 'binary-tree-maximum-path-sum', 'Binary Tree Maximum Path Sum', 'hard', 'Trees'],
      [
        102,
        'binary-tree-level-order-traversal',
        'Binary Tree Level Order Traversal',
        'medium',
        'BFS/DFS',
      ],
      [
        297,
        'serialize-and-deserialize-binary-tree',
        'Serialize and Deserialize Binary Tree',
        'hard',
        'Trees',
      ],
      [572, 'subtree-of-another-tree', 'Subtree of Another Tree', 'easy', 'Trees'],
      [
        105,
        'construct-binary-tree-from-preorder-and-inorder-traversal',
        'Construct Binary Tree from Preorder and Inorder Traversal',
        'medium',
        'Trees',
      ],
      [98, 'validate-binary-search-tree', 'Validate Binary Search Tree', 'medium', 'BST'],
      [230, 'kth-smallest-element-in-a-bst', 'Kth Smallest Element in a BST', 'medium', 'BST'],
      [
        235,
        'lowest-common-ancestor-of-a-binary-search-tree',
        'Lowest Common Ancestor of a Binary Search Tree',
        'medium',
        'BST',
      ],
      [208, 'implement-trie-prefix-tree', 'Implement Trie (Prefix Tree)', 'medium', 'Tries'],
      [
        211,
        'design-add-and-search-words-data-structure',
        'Design Add and Search Words Data Structure',
        'medium',
        'Tries',
      ],
      [212, 'word-search-ii', 'Word Search II', 'hard', 'Tries'],
    ],
  ],
  [
    'Heap',
    [
      [347, 'top-k-frequent-elements', 'Top K Frequent Elements', 'medium', 'Heap'],
      [295, 'find-median-from-data-stream', 'Find Median from Data Stream', 'hard', 'Heap'],
    ],
  ],
];

const ALL = SECTIONS.flatMap(([section, rows]) => rows.map((r) => ({ section, row: r })));

export const problemSeeds: (typeof problems.$inferInsert)[] = ALL.map(
  ({ row: [lcNumber, slug, title, difficulty] }) => ({
    id: seedProblemId(lcNumber),
    lcNumber,
    slug,
    title,
    difficulty,
    url: problemUrl(slug),
  }),
);

export const problemTagSeeds: (typeof problemTags.$inferInsert)[] = ALL.map(({ row }) => ({
  problemId: seedProblemId(row[0]),
  tag: row[4],
}));

export const sheetSeeds: (typeof sheets.$inferInsert)[] = [
  { id: BLIND_75_SHEET_ID, name: 'Blind 75' },
];

export const sheetItemSeeds: (typeof sheetItems.$inferInsert)[] = ALL.map(
  ({ section, row }, i) => ({
    id: `seed-si-${row[0]}`,
    sheetId: BLIND_75_SHEET_ID,
    problemId: seedProblemId(row[0]),
    section,
    sortOrder: i,
  }),
);
