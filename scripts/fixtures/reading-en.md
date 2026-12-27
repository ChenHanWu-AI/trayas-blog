A blog lists its oldest post first. How do we turn a model suggestion into a tested patch?

## Start with a failing example

Create two posts dated January 10 and January 12. The first link on the homepage should lead to the January 12 post. Check the English page as well.

### Give the model the right context

The homepage and the archive might use different queries. Read both before changing a shared helper.

## Close the loop

A tool can apply the patch. The runtime passes the test result back to the model so it can decide what to do next.

~~~js
const newestFirst = (a, b) => b.date.getTime() - a.date.getTime()
~~~

## Verify the outcome

Inspect the first link on both pages to confirm the behavior.
