// Leave room for ".md" in a 255-byte filename. IDs are ASCII only.
export const articleId =
  /^[a-z][a-z-]{0,254}\/(?=[a-z0-9-]{1,252}$)(?!(?:con|prn|aux|nul|com[1-9]|lpt[1-9])$)[a-z0-9]+(?:-[a-z0-9]+)*$/;
