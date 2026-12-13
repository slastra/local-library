import type { AiLook } from '~/utils/format'

/** The AI's state for this page, live: the one place the model's state and the connection meet. */
export function useAiState(): ComputedRef<AiLook> {
  const { model, online } = useLive()
  return computed(() => aiLook(model.value, online.value))
}
