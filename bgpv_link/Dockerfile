FROM tailscale/tailscale:stable
RUN apk add --no-cache jq
COPY run.sh /run.sh
RUN chmod a+x /run.sh
CMD ["/run.sh"]
