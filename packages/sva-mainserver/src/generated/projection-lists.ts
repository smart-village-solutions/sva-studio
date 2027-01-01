// Generated-style documents backed by the checked-in Mainserver schema snapshot.
const point = 'geoLocation { latitude longitude }';
const venues = `addresses { ${point} } location { ${point} }`;
const provider = `dataProvider { id name }`;
const categories = `categories { id }`;

export const svaMainserverNewsProjectionListDocument = /* GraphQL */ `
  query SvaMainserverNewsProjectionList($limit: Int, $skip: Int, $order: NewsItemsOrder) {
    newsItems(limit: $limit, skip: $skip, order: $order) {
      id title address { ${point} } contentBlocks { title } author createdAt updatedAt publicationDate publishedAt visible ${categories} ${provider}
    }
  }
`;

export const svaMainserverEventProjectionListDocument = /* GraphQL */ `
  query SvaMainserverEventProjectionList($limit: Int, $skip: Int, $order: EventRecordsOrder) {
    eventRecords(limit: $limit, skip: $skip, order: $order) {
      id title createdAt updatedAt visible ${venues} category { id } ${categories} ${provider}
    }
  }
`;

export const svaMainserverPoiProjectionListDocument = /* GraphQL */ `
  query SvaMainserverPoiProjectionList($limit: Int, $skip: Int, $order: PointsOfInterestOrder) {
    pointsOfInterest(limit: $limit, skip: $skip, order: $order) {
      id name createdAt updatedAt active visible ${venues} category { id } ${categories} ${provider}
    }
  }
`;

export const svaMainserverGenericItemProjectionListDocument = /* GraphQL */ `
  query SvaMainserverGenericItemProjectionList($limit: Int, $skip: Int, $order: GenericItemOrder, $includeJobFields: Boolean! = false, $includeConstructionSiteFields: Boolean! = false, $includeDates: Boolean! = false) {
    genericItems(limit: $limit, skip: $skip, order: $order) {
      id title genericType author payload pointOfInterest { id } createdAt updatedAt publicationDate publishedAt visible ${provider}
      categories { id name @include(if: $includeConstructionSiteFields) }
      companies @include(if: $includeJobFields) { name address { ${point} } }
      addresses { ${point} }
      locations { name @include(if: $includeConstructionSiteFields) ${point} }
      dates @include(if: $includeDates) { dateStart @include(if: $includeConstructionSiteFields) dateEnd }
    }
  }
`;

export const svaMainserverSurveyProjectionListDocument = /* GraphQL */ `
  query SvaMainserverSurveyProjectionList($order: SurveyPollsOrder) {
    surveys(order: $order) {
      id title status createdAt updatedAt publishedAt archivedAt visible ${provider}
    }
  }
`;
