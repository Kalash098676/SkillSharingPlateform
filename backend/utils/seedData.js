import { Category, Skill, Badge, User, UserSkill, Setting, Match } from '../models/index.js';

export const CATEGORIES = [
  { name: 'Programming', slug: 'programming', icon: 'Code2', description: 'Languages, algorithms and software engineering', skills: ['Python', 'JavaScript', 'Java', 'C++', 'Go', 'Data Structures & Algorithms', 'Machine Learning', 'SQL'] },
  { name: 'Web Development', slug: 'web-development', icon: 'Globe', description: 'Frontend, backend and full-stack web', skills: ['React', 'HTML', 'CSS', 'Node.js', 'Django', 'Next.js', 'Tailwind CSS', 'MongoDB'] },
  { name: 'Designing', slug: 'designing', icon: 'Palette', description: 'UI/UX, graphic and product design', skills: ['UI/UX Design', 'Figma', 'Graphic Design', 'Illustration', 'Adobe Photoshop'] },
  { name: 'Marketing', slug: 'marketing', icon: 'Megaphone', description: 'Growth, content and digital marketing', skills: ['SEO', 'Content Writing', 'Social Media Marketing', 'Email Marketing'] },
  { name: 'Communication', slug: 'communication', icon: 'MessagesSquare', description: 'Speaking, writing and soft skills', skills: ['Public Speaking', 'Business Writing', 'Interview Preparation', 'Storytelling'] },
  { name: 'Photography', slug: 'photography', icon: 'Camera', description: 'Shooting, editing and visual storytelling', skills: ['Portrait Photography', 'Photo Editing', 'Adobe Lightroom', 'Videography'] },
  { name: 'Business', slug: 'business', icon: 'Briefcase', description: 'Entrepreneurship, finance and management', skills: ['Product Management', 'Financial Modeling', 'Excel', 'Entrepreneurship'] },
  { name: 'Languages', slug: 'languages', icon: 'Languages', description: 'Spoken and written languages', skills: ['English', 'Spanish', 'French', 'German', 'Japanese', 'Hindi'] },
  { name: 'Other', slug: 'other', icon: 'Sparkles', description: 'Everything else worth sharing', skills: ['Guitar', 'Cooking', 'Chess'] },
];

export const BADGES = [
  { name: 'First Exchange', description: 'Completed your first skill exchange', icon: 'Handshake', criteria: { metric: 'exchangesCompleted', threshold: 1 } },
  { name: 'Knowledge Sharer', description: 'Taught 3 learning sessions', icon: 'GraduationCap', criteria: { metric: 'sessionsTaught', threshold: 3 } },
  { name: 'Fast Learner', description: 'Attended 3 learning sessions as a learner', icon: 'Zap', criteria: { metric: 'sessionsLearned', threshold: 3 } },
  { name: '5 Sessions Completed', description: 'Completed 5 sessions (teaching or learning)', icon: 'Target', criteria: { metric: 'sessionsCompleted', threshold: 5 } },
  { name: '10 Sessions Completed', description: 'Completed 10 sessions (teaching or learning)', icon: 'Trophy', criteria: { metric: 'sessionsCompleted', threshold: 10 } },
  { name: 'Community Champion', description: 'Reached 1,000 points', icon: 'Crown', pointsRequired: 1000, criteria: { metric: 'points', threshold: 1000 } },
];

const DEMO_USERS = [
  { name: 'Aarav Sharma', email: 'aarav@demo.skillbridge.app', bio: 'Frontend engineer who loves building delightful React interfaces. Looking to get into data science.', location: 'Bengaluru, India', experienceLevel: 'advanced', interests: ['open source', 'ai', 'music'], availability: ['weekday-evenings', 'weekend-mornings'], languages: ['English', 'Hindi'], learningPreferences: ['video-call', 'screen-sharing'], teach: [['React', 'advanced'], ['HTML', 'advanced'], ['CSS', 'advanced']], learn: [['Python', 'beginner'], ['Machine Learning', 'beginner']] },
  { name: 'Priya Nair', email: 'priya@demo.skillbridge.app', bio: 'Backend developer working with Python and Django. Want to level up my frontend skills.', location: 'Kochi, India', experienceLevel: 'intermediate', interests: ['ai', 'travel', 'open source'], availability: ['weekday-evenings', 'weekend-afternoons'], languages: ['English', 'Malayalam'], learningPreferences: ['video-call', 'project-based'], teach: [['Python', 'advanced'], ['Django', 'intermediate'], ['SQL', 'intermediate']], learn: [['React', 'beginner'], ['Tailwind CSS', 'beginner']] },
  { name: 'Lucas Martin', email: 'lucas@demo.skillbridge.app', bio: 'Product designer from Lyon. I teach Figma and French, and I am learning to code.', location: 'Lyon, France', experienceLevel: 'advanced', interests: ['design', 'photography', 'travel'], availability: ['weekend-mornings', 'weekend-afternoons'], languages: ['French', 'English'], learningPreferences: ['video-call', 'screen-sharing'], teach: [['Figma', 'advanced'], ['UI/UX Design', 'advanced'], ['French', 'advanced']], learn: [['JavaScript', 'beginner'], ['React', 'beginner']] },
  { name: 'Sofia Garcia', email: 'sofia@demo.skillbridge.app', bio: 'Marketing lead and native Spanish speaker. Curious about photography and data.', location: 'Madrid, Spain', experienceLevel: 'intermediate', interests: ['photography', 'writing', 'travel'], availability: ['weekday-mornings', 'weekend-mornings'], languages: ['Spanish', 'English'], learningPreferences: ['text-chat', 'video-call'], teach: [['Spanish', 'advanced'], ['SEO', 'advanced'], ['Content Writing', 'intermediate']], learn: [['Photo Editing', 'beginner'], ['Python', 'beginner']] },
  { name: 'Kenji Tanaka', email: 'kenji@demo.skillbridge.app', bio: 'Photographer and video editor based in Osaka. Want to improve my English and learn web basics.', location: 'Osaka, Japan', experienceLevel: 'advanced', interests: ['photography', 'music', 'design'], availability: ['weekday-evenings', 'weekend-evenings'], languages: ['Japanese', 'English'], learningPreferences: ['video-call', 'project-based'], teach: [['Portrait Photography', 'advanced'], ['Photo Editing', 'advanced'], ['Japanese', 'advanced']], learn: [['English', 'intermediate'], ['HTML', 'beginner']] },
  { name: 'Emily Chen', email: 'emily@demo.skillbridge.app', bio: 'Data analyst who enjoys teaching Excel and SQL. Practising public speaking for conferences.', location: 'Toronto, Canada', experienceLevel: 'intermediate', interests: ['ai', 'writing', 'chess'], availability: ['weekday-evenings', 'weekend-afternoons'], languages: ['English', 'Mandarin'], learningPreferences: ['video-call', 'text-chat'], teach: [['Excel', 'advanced'], ['SQL', 'advanced'], ['English', 'advanced']], learn: [['Public Speaking', 'beginner'], ['Machine Learning', 'intermediate']] },
];

// Runs on every boot, so writes are batched: a few round-trips to the database instead of one per item.
async function upsertCategoriesAndSkills() {
  await Category.bulkWrite(
    CATEGORIES.map((c) => ({
      updateOne: {
        filter: { slug: c.slug },
        update: { $setOnInsert: { name: c.name, slug: c.slug, icon: c.icon, description: c.description } },
        upsert: true,
      },
    })),
    { ordered: false }
  );
  const cats = await Category.find({ slug: { $in: CATEGORIES.map((c) => c.slug) } }, '_id slug').lean();
  const catIdBySlug = new Map(cats.map((c) => [c.slug, c._id]));
  await Skill.bulkWrite(
    CATEGORIES.flatMap((c) =>
      c.skills.map((name) => ({
        updateOne: {
          filter: { nameLower: name.toLowerCase() },
          update: { $setOnInsert: { name, nameLower: name.toLowerCase(), category: catIdBySlug.get(c.slug) } },
          upsert: true,
        },
      }))
    ),
    { ordered: false }
  );
}

async function upsertBadges() {
  await Badge.bulkWrite(
    BADGES.map((b) => ({ updateOne: { filter: { name: b.name }, update: { $set: b }, upsert: true } })),
    { ordered: false }
  );
}

export async function seedDemoUsers(password = 'Demo@1234') {
  for (const d of DEMO_USERS) {
    if (await User.exists({ email: d.email })) continue;
    const { teach, learn, ...profile } = d;
    const user = await User.create({ ...profile, password, role: 'user' });
    for (const [type, list] of [['teach', teach], ['learn', learn]]) {
      for (const [name, level] of list) {
        const skill = await Skill.findOne({ nameLower: name.toLowerCase() });
        if (skill) await UserSkill.create({ user: user._id, skill: skill._id, type, proficiencyLevel: level });
      }
    }
  }
}

export async function ensureAdmin() {
  const email = (process.env.ADMIN_EMAIL || 'admin@skillbridge.app').toLowerCase();
  if (await User.exists({ email })) return;
  await User.create({
    name: process.env.ADMIN_NAME || 'Platform Admin',
    email,
    password: process.env.ADMIN_PASSWORD || 'ChangeMe@123',
    role: 'admin',
  });
  console.log(`Admin account created: ${email}`);
}

/**
 * Matches used to be a per-viewer recommendation cache (userOne/userTwo). They are now two-sided
 * pair records. The old documents held only re-computable scores, so they are removed along with
 * their unique index (which would otherwise block the new documents).
 */
async function dropLegacyMatchCache() {
  const coll = Match.collection;
  const legacy = await coll.deleteMany({ userOne: { $exists: true } });
  const indexes = await coll.indexes().catch(() => []);
  for (const i of indexes) {
    if ('userOne' in i.key || 'userTwo' in i.key) await coll.dropIndex(i.name);
  }
  if (legacy.deletedCount) console.log(`Removed ${legacy.deletedCount} legacy match-cache documents`);
  await Match.createIndexes();
}

/** Idempotent: safe to run on every boot. */
export async function ensureBaseData({ withDemo = false } = {}) {
  await dropLegacyMatchCache();
  await upsertCategoriesAndSkills();
  await upsertBadges();
  await Setting.get();
  if (withDemo) {
    await ensureAdmin();
    await seedDemoUsers();
  }
}
