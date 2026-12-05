'use server';

export async function signup(form: FormData) {
  const email = form.get('email');
  const record = Object.fromEntries(form);
  return [email, record.phone];
}

export async function invalidAction() {
  const form = new FormData();
  return form.get('ignored');
}

async function internal(form: FormData) {
  return form.get('ignored');
}
