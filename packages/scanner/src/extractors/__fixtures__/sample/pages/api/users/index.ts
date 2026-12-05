export default function handler(req: { method: string; body: { email: string } }) {
  if (req.method === 'POST') {
    const { email } = req.body;
    return email;
  }
}
