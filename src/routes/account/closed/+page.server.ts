import type { PageServerLoad } from './$types';

export const load: PageServerLoad = ({ url }) => ({ signInLeft: url.searchParams.get('sign-in') === 'left' });
