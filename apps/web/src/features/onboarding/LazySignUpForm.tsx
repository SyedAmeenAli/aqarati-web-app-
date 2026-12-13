'use client';

import { lazy, Suspense, type ComponentProps } from 'react';

const SignUpForm = lazy(() => import('./SignUpForm').then((module) => ({ default: module.SignUpForm })));

/** The sign-up form as one chunk shared by the sign-up and invitation pages (the bundle budget counts every copy). */
export function LazySignUpForm(props: ComponentProps<typeof SignUpForm>) {
  return (
    <Suspense>
      <SignUpForm {...props} />
    </Suspense>
  );
}
