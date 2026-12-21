// Classicade data and email: Cosmos DB (serverless) and Azure Communication Services Email
// with a free Azure Managed Domain. The web app itself is created with the Azure CLI (see
// docs/deploy.md), and its settings are set with `az webapp config appsettings set`, which
// merges, rather than here, where a template would replace the whole list.
//
//   az deployment group create --resource-group <rg> --template-file infra/main.bicep \
//     --parameters namePrefix=classicade<initials> location=<web app region>

@description('Prefix for resource names. Cosmos account names are globally unique (lowercase letters and digits).')
@minLength(3)
@maxLength(20)
param namePrefix string

@description('Region for Cosmos DB: pass the web app\'s region.')
param location string = resourceGroup().location

@description('Where ACS stores email data at rest.')
param dataLocation string = 'India'

var cosmosAccountName = toLower('${namePrefix}-cosmos')

// Serverless: billed per request unit, nothing when idle.
resource cosmos 'Microsoft.DocumentDB/databaseAccounts@2024-05-15' = {
  name: cosmosAccountName
  location: location
  kind: 'GlobalDocumentDB'
  properties: {
    databaseAccountOfferType: 'Standard'
    capabilities: [{ name: 'EnableServerless' }]
    locations: [{ locationName: location, failoverPriority: 0 }]
    consistencyPolicy: { defaultConsistencyLevel: 'Session' }
    minimalTlsVersion: 'Tls12'
  }
}

resource database 'Microsoft.DocumentDB/databaseAccounts/sqlDatabases@2024-05-15' = {
  parent: cosmos
  name: 'classicade'
  properties: { resource: { id: 'classicade' } }
}

var containers = [
  { name: 'users', pk: '/id', ttl: false }
  { name: 'codes', pk: '/id', ttl: true } // every code doc sets its own ttl
  { name: 'results', pk: '/day', ttl: false } // one partition per daily
  { name: 'standings', pk: '/id', ttl: false }
  { name: 'meta', pk: '/id', ttl: false }
  { name: 'progress', pk: '/id', ttl: false }
]

resource containerResources 'Microsoft.DocumentDB/databaseAccounts/sqlDatabases/containers@2024-05-15' = [for c in containers: {
  parent: database
  name: c.name
  properties: {
    resource: union({ id: c.name, partitionKey: { paths: [c.pk], kind: 'Hash' } }, c.ttl ? { defaultTtl: -1 } : {})
  }
}]

resource emailService 'Microsoft.Communication/emailServices@2023-04-01' = {
  name: toLower('${namePrefix}-email')
  location: 'global'
  properties: { dataLocation: dataLocation }
}

resource emailDomain 'Microsoft.Communication/emailServices/domains@2023-04-01' = {
  parent: emailService
  name: 'AzureManagedDomain'
  location: 'global'
  properties: { domainManagement: 'AzureManaged', userEngagementTracking: 'Disabled' }
}

resource communicationService 'Microsoft.Communication/communicationServices@2023-04-01' = {
  name: toLower('${namePrefix}-acs')
  location: 'global'
  properties: { dataLocation: dataLocation, linkedDomains: [emailDomain.id] }
}

output cosmosAccountName string = cosmos.name
output communicationServiceName string = communicationService.name
output senderAddress string = 'DoNotReply@${emailDomain.properties.mailFromSenderDomain}'
