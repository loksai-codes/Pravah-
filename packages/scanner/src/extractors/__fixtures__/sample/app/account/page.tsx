import { signup as createAccount } from './actions';

export default function Account() {
  return <form action={createAccount}><input name="email" /></form>;
}
