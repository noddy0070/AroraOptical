export const parsePagination = (pageValue, limitValue, maxLimit = 50) => {
  const page = pageValue === undefined ? 1 : Number(pageValue);
  const requestedLimit = limitValue === undefined ? 10 : Number(limitValue);

  if (!Number.isInteger(page) || page < 1 || !Number.isInteger(requestedLimit) || requestedLimit < 1) {
    return null;
  }

  return {
    page,
    limit: Math.min(requestedLimit, maxLimit),
  };
};
