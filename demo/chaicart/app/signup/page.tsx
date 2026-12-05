import { signup } from '../actions';

export default async function SignupPage({ searchParams }: {
  searchParams: Promise<{ error?: string }>;
}) {
  const { error } = await searchParams;

  return (
    <>
      <h1>Create an account</h1>
      <p>Use fictional details in this local demo.</p>
      {error === 'invalid' && <p role="alert">Check the details and try again.</p>}
      {error === 'duplicate' && <p role="alert">That email is already registered. Use another fictional email.</p>}
      <form action={signup}>
        <label>Name<input name="name" required maxLength={100} /></label>
        <label>Email<input name="email" type="email" required /></label>
        <label>Phone<input name="phone" type="tel" required pattern={"\\+?[0-9]{10,15}"} /></label>
        <label>Date of birth<input name="dateOfBirth" type="date" required /></label>
        <label>PAN (optional)<input name="panNumber" pattern="[A-Z]{5}[0-9]{4}[A-Z]" maxLength={10} /></label>
        <button type="submit">Create account</button>
      </form>
    </>
  );
}