import { ApiError } from "./api"

/**
 * Split a failed save into messages for the form's fields and one message
 * for the whole form.
 *
 * `fields` maps the API's field names to the form's, for example
 * { category_name: "name" }. A 422 error's field messages go under those
 * fields. Anything else, such as a 503 "uploads aren't set up" or a lost
 * connection, becomes the form message, as does a 422 field the form
 * doesn't show.
 */
export const toFormErrors = <Field extends string>(error: unknown, fields: Record<string, Field>) => {
  const fieldErrors: Partial<Record<Field, string>> = {}
  let formError: string | null = null

  if (error instanceof ApiError) {
    for (const [apiField, message] of Object.entries(error.fieldErrors)) {
      const field = fields[apiField]
      if (field) fieldErrors[field] = message
      else formError ??= message
    }
    if (Object.keys(error.fieldErrors).length === 0) formError = error.message
  } else {
    formError = "Something went wrong. Please try again."
  }

  return { fieldErrors, formError }
}
