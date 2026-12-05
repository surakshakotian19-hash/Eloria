import { useState } from 'react';
import { EmptyState, PanelCard, StatusBadge } from '../../components/AdminUI';
import { hasPermission } from '../../lib/rbac';
import { adminService } from '../../services/adminService';

export function ReviewsModerationCard({ actor, reviews, onRefresh, onFeedback }) {
  const canModerate = hasPermission(actor, 'reviews:moderate');
  const [busyId, setBusyId] = useState(null);

  const handleModerate = async (reviewId, nextStatus) => {
    setBusyId(reviewId);
    try {
      await adminService.moderateReview(actor, reviewId, nextStatus);
      onFeedback('success', `Review marked ${nextStatus}.`);
      await onRefresh();
    } catch (err) {
      onFeedback('error', err instanceof Error ? err.message : 'Unable to moderate review.');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <PanelCard title="Customer Review Moderation" eyebrow="Verified Feedback">
      {reviews.length === 0 ? (
        <EmptyState
          title="No customer reviews yet"
          description="Submitted customer reviews enter moderation here before appearing publicly."
        />
      ) : (
        <div className="grid gap-3">
          {reviews.map((rev) => (
            <article
              key={rev.id}
              className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border-subtle bg-surface-page p-4 text-xs"
            >
              <div className="grid gap-1">
                <div className="flex flex-wrap items-center gap-2">
                  <strong>
                    {rev.title} (★ {rev.rating}/5)
                  </strong>
                  <StatusBadge
                    label={rev.moderation_status}
                    tone={
                      rev.moderation_status === 'approved'
                        ? 'success'
                        : rev.moderation_status === 'rejected'
                          ? 'error'
                          : 'accent'
                    }
                  />
                  {rev.is_verified_purchase && (
                    <StatusBadge label="Verified Purchase" tone="success" />
                  )}
                </div>
                <p className="text-text-secondary">
                  {rev.author_name} on <strong>{rev.product?.title || rev.product_id}</strong> —{' '}
                  {rev.body}
                </p>
              </div>

              {canModerate && (
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={busyId === rev.id}
                    onClick={() => void handleModerate(rev.id, 'approved')}
                    className="cursor-pointer rounded-full bg-olive-700 px-3 py-1 font-semibold text-ivory-50 disabled:opacity-50"
                  >
                    Approve
                  </button>
                  <button
                    type="button"
                    disabled={busyId === rev.id}
                    onClick={() => void handleModerate(rev.id, 'rejected')}
                    className="cursor-pointer rounded-full border border-error px-3 py-1 font-semibold text-error disabled:opacity-50"
                  >
                    Reject
                  </button>
                </div>
              )}
            </article>
          ))}
        </div>
      )}
    </PanelCard>
  );
}
