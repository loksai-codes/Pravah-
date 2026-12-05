import { Router as makeRouter } from 'express';
import { Resend as Mailer } from 'resend';

const router = makeRouter();
const mailer = new Mailer();

function submit(req: { body: { email: string } }) {
  const body = req.body;
  mailer.emails.send({ to: body.email });
}
router.post('/profile', submit);

const unrelated = { post(_path: string, _handler: unknown) {} };
unrelated.post('/unrelated', submit);
