export async function POST(request: Request) {
  const form = await request.formData();
  const read = form.getAll('attachments');
  const phone = form.get('phone');
  return [read, phone];
}
