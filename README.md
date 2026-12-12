This is a [Next.js](https://nextjs.org) project bootstrapped with [`create-next-app`](https://nextjs.org/docs/app/api-reference/cli/create-next-app).

## Getting Started

First, run the development server:

```bash
npm run dev
# or
yarn dev
# or
pnpm dev
# or
bun dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

You can start editing the page by modifying `app/page.tsx`. The page auto-updates as you edit the file.

This project uses [`next/font`](https://nextjs.org/docs/app/building-your-application/optimizing/fonts) to automatically optimize and load [Geist](https://vercel.com/font), a new font family for Vercel.

## Private admin plan sync

Set `ADMIN_PLAN_SECRET` as a Vercel environment variable for Production and Preview. Use a long, randomly generated secret and keep it private. The planner's **فضای خصوصی مدیر** panel saves the current plan; the viewer's matching panel loads it on another device. Progress is synced after loading the private plan. The admin API also requires `MONGODB_URI`.

The secret is never embedded in the site bundle. It is sent to the server only in an HTTPS Authorization header. On a personal device, enable **ذخیرهٔ کلید روی همین دستگاه** to remember it between browser sessions. If the site is offline, locally saved progress queues and syncs when connectivity returns. If multiple devices edit progress while offline, the most recently synced snapshot replaces the prior one.

## Offline use

The site registers a service worker and caches its pages and assets after the first online visit. Previously loaded pages and local tools remain available offline; remote admin-plan loading requires internet, while queued progress syncs after reconnecting.

## Learn More

To learn more about Next.js, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.

You can check out [the Next.js GitHub repository](https://github.com/vercel/next.js) - your feedback and contributions are welcome!

## Deploy on Vercel

The easiest way to deploy your Next.js app is to use the [Vercel Platform](https://vercel.com/new?utm_medium=default-template&filter=next.js&utm_source=create-next-app&utm_campaign=create-next-app-readme) from the creators of Next.js.

Check out our [Next.js deployment documentation](https://nextjs.org/docs/app/building-your-application/deploying) for more details.
