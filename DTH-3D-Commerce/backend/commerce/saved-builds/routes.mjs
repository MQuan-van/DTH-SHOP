import { createSavedBuildService } from './service.mjs';

const asyncRoute = handler => (req, res, next) => Promise.resolve(handler(req, res)).catch(next);

export function installSavedBuilds(router, { SavedBuild, User, Product, Vehicle, authenticated, writeLimit }) {
  const service = createSavedBuildService({ SavedBuild, User, Product, Vehicle });
  const base = '/account/builds';
  const detail = `${base}/:id`;
  router.get(base, authenticated, asyncRoute(async (req, res) => {
    res.json({ data: await service.list(req.auth.user._id) });
  }));
  router.post(base, authenticated, writeLimit, asyncRoute(async (req, res) => {
    const { record, created } = await service.create(req.auth.user._id, req.body);
    res.status(created ? 201 : 200).json({ data: record });
  }));
  router.get(detail, authenticated, asyncRoute(async (req, res) => {
    res.json({ data: await service.get(req.auth.user._id, req.params.id) });
  }));
  router.put(detail, authenticated, writeLimit, asyncRoute(async (req, res) => {
    res.json({ data: await service.update(req.auth.user._id, req.params.id, req.body) });
  }));
  router.delete(detail, authenticated, writeLimit, asyncRoute(async (req, res) => {
    res.json({ data: await service.remove(req.auth.user._id, req.params.id, req.body) });
  }));
}
