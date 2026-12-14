import { InputError } from '../../../shared/domain.mjs';
import { publicGarageUser } from '../../../shared/garage.mjs';
import { normalizeProfileCommand, profileSnapshot } from '../../../shared/profile.mjs';

const route = fn => (req, res, next) => Promise.resolve(fn(req, res)).catch(next);
const matches = (user, command) => user && user.displayName === command.displayName && user.phone === command.phone;
const conflict = () => new InputError('Your profile changed in another tab. Reload saved details before trying again.', 409);

export function installProfile(router, { User, authenticated, writeLimit }) {
  router.get('/account/profile', authenticated, route(async (req, res) => res.json({ user: publicGarageUser(req.auth.user) })));
  router.put('/account/profile', authenticated, writeLimit, route(async (req, res) => {
    const command = normalizeProfileCommand(req.body), current = profileSnapshot(req.auth.user);
    // A repeated acknowledged or interrupted save with the same values is a no-op.
    if (matches(current, command)) return res.json({ user: publicGarageUser(req.auth.user) });
    if (current.profileRevision !== command.revision) throw conflict();
    const revision = command.revision === 0 ? { $or: [{ profileRevision: 0 }, { profileRevision: { $exists: false } }] } : { profileRevision: command.revision };
    const saved = await User.findOneAndUpdate({ _id: req.auth.user._id, disabled: false, ...revision },
      { $set: { displayName: command.displayName, phone: command.phone }, $inc: { profileRevision: 1 } },
      { new: true, runValidators: true, writeConcern: { w: 'majority', j: true } });
    if (saved) return res.json({ user: publicGarageUser(saved) });
    const latest = await User.findOne({ _id: req.auth.user._id, disabled: false });
    if (!latest) throw new InputError('Please sign in again.', 401);
    if (matches(profileSnapshot(latest), command)) return res.json({ user: publicGarageUser(latest) });
    throw conflict();
  }));
}
