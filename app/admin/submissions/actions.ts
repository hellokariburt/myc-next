'use server';

import { revalidatePath } from 'next/cache';
import prisma from '@/lib/prisma';
import { isAdmin } from '@/lib/auth/admin';
import { approveSubmission } from '@/lib/services/approveSubmission';
import { triggerSnapshotRebuild } from '@/lib/services/triggerRebuild';

export async function approveSubmissionAction(formData: FormData) {
  if (!isAdmin()) return;
  const id = String(formData.get('id') || '');
  if (!id) return;
  await approveSubmission(BigInt(id));
  // Public pages read the baked snapshot, not Neon, so the approved mic surfaces
  // only after a rebuild. Kick a deploy to regenerate the snapshot with it.
  // (No-op until VERCEL_DEPLOY_HOOK_URL is set — see triggerRebuild.)
  await triggerSnapshotRebuild('submission-approved');
  revalidatePath('/admin/submissions');
}

export async function rejectSubmissionAction(formData: FormData) {
  if (!isAdmin()) return;
  const id = String(formData.get('id') || '');
  if (!id) return;
  await prisma.mic_submissions.update({
    where: { id: BigInt(id) },
    data: { status: 'rejected' },
  });
  revalidatePath('/admin/submissions');
}
