// The residents of every Studiolo: Lorenzo Ghiberti and Bianca Visconti.
// They are real accounts (members of General, senders of the welcome letter) whose passwords are
// long random strings that are never stored or shown anywhere, so nobody can sign in as them.
// Their ids are kept in data/residents.json, so a person who registered "lorenzo" before the
// residents existed is never mistaken for one (the resident then gets "lorenzo.ghiberti").
import crypto from 'node:crypto';

export const RESIDENTS = [
  { key: 'lorenzo', usernames: ['lorenzo', 'lorenzo.ghiberti', 'lorenzo-studiolo'], displayName: 'Lorenzo Ghiberti' },
  { key: 'bianca', usernames: ['bianca', 'bianca.visconti', 'bianca-studiolo'], displayName: 'Bianca Visconti' },
];

const docOf = (s) => s.store.doc('residents.json', { ids: {} });
const creating = new Set(); // usernames of residents being created right now

/** Creates the residents the first time and returns { lorenzo, bianca } (user records). */
export function ensureResidents(s) {
  const doc = docOf(s);
  const out = {};
  for (const r of RESIDENTS) {
    let user = doc.data.ids[r.key] ? s.auth.getUser(doc.data.ids[r.key]) : null;
    if (!user) {
      const username = r.usernames.find((n) => !s.auth.findByUsername(n));
      if (!username) continue;
      // While the account is created, user:created listeners already see it as a resident.
      const password = crypto.randomBytes(32).toString('base64url');
      creating.add(username);
      try {
        user = s.auth.createUser({ username, password, displayName: r.displayName });
      } finally {
        creating.delete(username);
      }
      doc.data.ids[r.key] = user.id;
      doc.save();
    }
    out[r.key] = user;
  }
  return out;
}

export function isResident(s, userId) {
  if (Object.values(docOf(s).data.ids).includes(userId)) return true;
  const user = creating.size ? s.auth.getUser(userId) : null;
  return !!user && creating.has(user.username);
}
